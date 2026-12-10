"use strict";
const choiceTypes = ["single", "multi"];
const questionTypes = [...choiceTypes, "definition", "short", "theory", "calculation", "programming", "scenario"];
let attemptRows = [],
  openAttempt = null,
  savingAttempt = false;
// Page-owned immutable candidates whose durable insert has not been verified.
// Keyed by workspace, assessment position and complete assessment identity.
const failedSubmissionWrites=new Map();
// A preflight candidate has never attempted an insert. It cannot displace
// an earlier pending submission discovered during history recovery.
const preflightSubmissionCandidates=new WeakSet();
// Preserve the history baseline of an attempted insert across retries.
const submissionInsertBaselines=new WeakMap();
const submissionHistoryConflicts=new WeakSet();
const submissionWriteKey=(scope,k,testId)=>JSON.stringify([scope,k,testId]);
function currentFailedSubmission() {
  const t=currentTest();
  return t && sessionKey
    ?failedSubmissionWrites.get(submissionWriteKey(sessionKey,activeKey(),t.id)):undefined;
}
function discardFailedSubmission(id) {
  if (busy || savingAttempt) return false;
  const entry=[...failedSubmissionWrites].find(([,snapshot])=>snapshot.id===id);
  if (!entry) return false;
  failedSubmissionWrites.delete(entry[0]);
  // An existing generic retry may still close over the discarded candidate.
  retry=null;
  updateSaved();
  return true;
}

// Track unresolved persistence failures by the existing, fully scoped storage key.
// Failed writes retain the exact value in memory until that key is saved again.
const failedDraftWrites = new Map();
const failedDraftReads = new Set();
const observedDraftBytes = new Map();
const draftWriteConflicts = new Set();
function hasDraftFailures() {
  return failedDraftWrites.size > 0 || failedDraftReads.size > 0;
}
function persistDraftValue(key, value) {
  try {
    const next=JSON.stringify(value);
    if (typeof localStorage.getItem==="function") {
      const current=localStorage.getItem(key);
      if (!observedDraftBytes.has(key)) observedDraftBytes.set(key,current);
      if (current!==observedDraftBytes.get(key) && current!==next) {
        draftWriteConflicts.add(key);
        throw Error("This answer changed in another tab.");
      }
    }
    localStorage.setItem(key,next);
    observedDraftBytes.set(key,next);
    draftWriteConflicts.delete(key);
    failedDraftWrites.delete(key);
    failedDraftReads.delete(key);
    if (typeof queueCloudPush==="function") queueCloudPush("draft",syncKeyFor(key),next);
    return true;
  } catch {
    failedDraftWrites.set(key, structuredClone(value));
    return false;
  }
}

function download(name, text, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], {
      type
    })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function draftPrefix(test) {
  return sessionKey + "/draft/" + encodeURIComponent(test.id) + "/";
}

function putAnswer(el) {
  const test = currentTest();
  if (!test) return;
  const draft = state.answers[test.id] || (state.answers[test.id] = {}),
    k = el.dataset.key;
  const value = el.type === "checkbox" ? Array.from(document.querySelectorAll('input[data-key="' + k +
    '"]:checked'), x => x.value) : el.value;
  draft[k] = value;
  if (!persistDraftValue(draftPrefix(test) + k, value)) {
    toast(draftWriteConflicts.has(draftPrefix(test)+k)
      ? "This answer changed in another tab. Your edit is unsaved. Download your answers before reopening the assessment."
      : "Draft save failed. Use Backup Answers or download a copy now.");
  }
  updateSaved();
  updateProgress();
}

// Each visit owns its async history reads, even when returning to the same room.
let hydrationGeneration = 0;
// Submission order never depends on when marking or feedback arrives.
function compareAttemptOrder(a,b) {
  return a.time-b.time || (a.id===b.id ? 0 : a.id>b.id ? 1 : -1);
}
function mergeAttemptHistory(existing, loaded) {
  const merged=new Map(loaded.map(a=>[a.id,a]));
  for(const a of existing) {
    const stored=merged.get(a.id);
    merged.set(a.id,a.result || !stored?.result ? a : {...a,result:stored.result});
  }
  return [...merged.values()].sort((a,b)=>compareAttemptOrder(b,a));
}
function belongsToCurrentAssessment(workspace, a) {
  return workspace.tests[a.k]?.id === a.test.id;
}
// The persisted grade attached to the latest marked snapshot is authoritative.
// Keep a newer cached summary if its snapshot is not yet in the loaded history;
// equal timestamps are resolved by immutable ID, not cached arrival order.
function refreshLatestMarkedResults(workspace,history) {
  const latest=new Map();
  for (const a of history) {
    if (!a.result || !belongsToCurrentAssessment(workspace,a)) continue;
    const previous=latest.get(a.k);
    if (!previous || compareAttemptOrder(a,previous)>0) latest.set(a.k,a);
  }
  for (const [k,a] of latest) {
    const cached=workspace.results[k];
    if (!cached || cached.time<=a.time)
      workspace.results[k]=a.result.time===a.time ? a.result : {...a.result,time:a.time};
  }
}
// Persist only the lookup and explicit retake decision; frozen attempts
// and grades remain the source of truth in IndexedDB.
let historyLoad=null, historyOwner=null;
function pendingFor(workspace,k,testId) {
  if(Object.hasOwn(workspace.pendingByTest||{},testId)) return workspace.pendingByTest[testId];
  return workspace.pending?.k===k ? workspace.pending.id : null;
}
function setPending(workspace,testId,id) {
  workspace.pendingByTest={...workspace.pendingByTest,[testId]:id};
}
function reconcilePending(workspace,history) {
  const latest=new Map();
  for(const a of history) {
    if(!belongsToCurrentAssessment(workspace,a)) continue;
    const previous=latest.get(a.test.id);
    if(!previous || compareAttemptOrder(a,previous)>0) latest.set(a.test.id,a);
  }
  for(const a of latest.values()) {
    setPending(workspace,a.test.id,!a.result && workspace.retakeFromByTest?.[a.test.id]!==a.id ? a.id : null);
  }
  workspace.pending=null;
}
function startRetake(workspace,attempt,history) {
  const latest=history.find(a=>a.test.id===attempt.test.id);
  workspace.retakeFromByTest={...workspace.retakeFromByTest,[attempt.test.id]:latest?.id||attempt.id};
  setPending(workspace,attempt.test.id,null);
  if(workspace.pending?.k===attempt.k) workspace.pending=null;
}
function preserveMarkedRows(previous, rows) {
  const prior=new Map((previous?.rows||[]).filter(r=>r.earned!==null && Number.isFinite(r.earned)).map(r=>[r.key,r]));
  return rows.map(r=>prior.get(r.key)||r);
}
// Stored records are untrusted even when their ID matches the lookup.
function validateRecoveredAttempt(a,key,scope) {
  const invalid=()=>{throw Error("A saved submission is invalid. Original records have not been changed.");};
  if(!responseRecord(a) || a.id!==key || a.scope!==scope ||
     !key.startsWith("attempt/"+scope+"/") ||
     (a.schema!==undefined && a.schema!=="folio-attempt-v1") ||
     !Number.isFinite(a.time) || a.time<0 || typeof a.k!=="string" || !/^(?:lesson-[0-9]+|mock(?:-[0-9]+)?)$/.test(a.k) ||
     !responseRecord(a.test) || !responseText(a.test.id) || !responseText(a.test.title) ||
     !Array.isArray(a.test.questions) || !a.test.questions.length) invalid();
  const ids=new Set(),safe=id=>typeof id==="string" && /^[a-zA-Z0-9_-]+$/.test(id) &&
     !["__proto__","constructor","prototype"].includes(id);
  for(const q of a.test.questions) {
    if(!responseRecord(q)||!safe(q.id)||ids.has(q.id)||typeof q.prompt!=="string")invalid();
    ids.add(q.id);
    const ps=q.parts===undefined?[q]:q.parts,seen=new Set();
    if(!Array.isArray(ps)||!ps.length)invalid();
    for(const p of ps) {
      if(!responseRecord(p)||!safe(p.id)||seen.has(p.id)||typeof p.prompt!=="string" ||
         !questionTypes.includes(p.type)||!Number.isSafeInteger(p.marks)||p.marks<1)invalid();
      seen.add(p.id);
      if(choiceTypes.includes(p.type)&&(!responseStrings(p.options)||p.options.length<2||
          new Set(p.options).size!==p.options.length))invalid();
    }
  }
  if(!Number.isSafeInteger(total(a.test)))invalid();
  validateValues(a.test,a.answers);
  return a;
}
function validateRecoveredGrade(record,a) {
  if(record===undefined||record===null)return undefined;
  const invalid=()=>{throw Error("Saved assessment feedback is invalid. Original records have not been changed.");};
  const r=record.result,parts=leaves(a.test);
  if(!responseRecord(record)||record.id!=="grade/"+a.id||!responseRecord(r)||
     r.k!==a.k||r.time!==a.time||JSON.stringify(r.answers)!==JSON.stringify(a.answers)||
     r.max!==total(a.test)||!Array.isArray(r.rows)||r.rows.length!==parts.length)invalid();
  let earned=0,marked=0;
  for(let i=0;i<parts.length;i++){
    const p=parts[i],row=r.rows[i];
    if(!responseRecord(row)||row.key!==p.key||typeof row.feedback!=="string"||
       (row.model!==undefined&&typeof row.model!=="string")||
       (row.correct!==undefined&&typeof row.correct!=="string")||
       (row.earned!==null&&(!Number.isFinite(row.earned)||row.earned<0||row.earned>p.marks)))invalid();
    if(row.earned!==null){earned+=row.earned;marked+=p.marks;}
  }
  if(r.earned!==earned||(r.markedMax!==undefined&&r.markedMax!==marked))invalid();
  for(const k of ["strengths","weaknesses","priorities"])if(r[k]!==undefined&&!responseStrings(r[k]))invalid();
  if(r.worked!==undefined&&typeof r.worked!=="string")invalid();
  return {...r,markedMax:marked,strengths:r.strengths||[],weaknesses:r.weaknesses||[],priorities:r.priorities||[],worked:r.worked||""};
}
function submissionHistoryGuard(snapshot,expectedIds) {
  const remaining=new Set(expectedIds);
  const conflict=()=>{
    const error=Error("Submission history changed in another tab. Your frozen answers are protected. Download them, discard the unsaved copy if appropriate, and reopen the assessment before starting an explicit retake.");
    error.code="SUBMISSION_HISTORY_CONFLICT";
    throw error;
  };
  return (record,key)=>{
    if (key===null) {
      if (remaining.size) conflict();
      return;
    }
    const a=validateRecoveredAttempt(record,key,snapshot.scope);
    if (a.test.id===snapshot.test.id && !remaining.delete(a.id)) conflict();
  };
}
async function persistFrozenAttempt(snapshot,expectedIds) {
  try{
    const guard=expectedIds===undefined?undefined:submissionHistoryGuard(snapshot,expectedIds);
    await Materials.add(snapshot,guard);
    if (typeof queueCloudPush==="function") queueCloudPush("attempt",syncKeyFor(snapshot.id),JSON.stringify(snapshot),{immediate:true});
    return snapshot;
  }
  catch(error){
    // An acknowledgement can fail after commit. Reuse only identical content.
    const existing=await Materials.get(snapshot.id);
    if(!existing)throw error;
    if(JSON.stringify(existing)!==JSON.stringify(snapshot))
      throw Error("A different frozen submission already owns this ID. No answers were overwritten.");
    return existing;
  }
}
let historyStatus="idle";
function hydrateDrafts({preserveHistory=false}={}) {
  const generation=++hydrationGeneration;
  const scope=sessionKey, workspace=state;
  const sameVisit=historyOwner?.scope===scope && historyOwner?.workspace===workspace;
  if (!preserveHistory || !sameVisit) {
    openAttempt=null;
    attemptRows=[];
  }
  // A recovery retry must not restore older storage values over an edited draft.
  if (!preserveHistory) for (const t of Object.values(state.tests)) restoreDraft(t);
  historyOwner={scope,workspace};
  if (!scope) {historyLoad=null;historyStatus="idle";updateSaved();return Promise.resolve(false);}
  historyStatus="loading";
  updateSaved();
  historyLoad=(async()=>Materials.attemptKeys(scope))().then(async keys => {
    const list = await Promise.all(keys.map(k => Materials.get(k)));
    list.forEach((a,i)=>validateRecoveredAttempt(a,keys[i],scope));
    const items=await Promise.all(list.map(async a=>({
      ...a,result:validateRecoveredGrade(await Materials.get("grade/"+a.id),a)
    })));
    if (scope===sessionKey && workspace===state && generation===hydrationGeneration) {
      attemptRows=mergeAttemptHistory(attemptRows,items);
      reconcilePending(state,attemptRows);
      refreshLatestMarkedResults(state,attemptRows);
      historyStatus="ready";
      updateSaved();
      if (tab === "results" || (!busy && (["overview","roadmap","mock-exams"].includes(tab) ||
          (tab==="teach" && state.view==="roadmap")))) render();
      return true;
    }
    return false;
  }).catch(e => {
    if (scope===sessionKey && workspace===state && generation===hydrationGeneration) {
      historyLoad=null;
      historyStatus="failed";
      updateSaved();
      report(e);
    }
    return false;
  });
  return historyLoad;
}

async function requireRecoveredHistory(scope,workspace) {
  if (!scope || sessionKey!==scope || state!==workspace)
    throw Error("The original study workspace is no longer active.");
  const load=historyOwner?.scope===scope && historyOwner?.workspace===workspace && historyLoad
    ? historyLoad : hydrateDrafts({preserveHistory:true});
  const recovered=await load;
  if (!recovered || historyLoad!==load || sessionKey!==scope || state!==workspace)
    throw Error("Previous submissions could not be recovered. Your draft is unchanged. Back up your answers or retry before submitting.");
}

function restoreDraft(t) {
  const d = state.answers[t.id] || (state.answers[t.id] = {});
  for (const p of leaves(t)) {
    const key = draftPrefix(t) + p.key;
    if (failedDraftWrites.has(key)) {
      d[p.key] = structuredClone(failedDraftWrites.get(key));
      continue;
    }
    try {
      const val = localStorage.getItem(key);
      observedDraftBytes.set(key,val);
      if (val !== null) d[p.key] = validateAnswerValue(p,JSON.parse(val));
      failedDraftReads.delete(key);
    } catch {
      failedDraftReads.add(key);
    }
  }
}

// Recover only conflicting answers in this exact assessment. Validate the
// complete selection before publishing any replacement; never write storage.
function conflictingDraftParts(t) {
  if (!t || !sessionKey) return [];
  return leaves(t).filter(p=>draftWriteConflicts.has(draftPrefix(t)+p.key));
}
function reloadConflictingDraft(t) {
  if (busy || savingAttempt || workspaceRecoveryActive() || catalogRestoreError ||
      !t || t!==currentTest()) return false;
  const parts=conflictingDraftParts(t);
  if (!parts.length) return false;
  const prefix=draftPrefix(t);
  const replacements=parts.map(p=>{
    const key=prefix+p.key,raw=localStorage.getItem(key);
    if (raw===null) throw Error("A conflicting saved answer is missing. Your unsaved answers are still available to download.");
    return {key,part:p.key,raw,value:validateAnswerValue(p,JSON.parse(raw))};
  });
  const draft=state.answers[t.id] || (state.answers[t.id]={});
  for (const {key,part,raw,value} of replacements) {
    draft[part]=value;
    observedDraftBytes.set(key,raw);
    failedDraftWrites.delete(key);
    failedDraftReads.delete(key);
    draftWriteConflicts.delete(key);
  }
  return true;
}

function freezeAnswers(t) {
  const d = answersFor(t.id);
  return Object.fromEntries(leaves(t).map(p => [p.key, structuredClone(d[p.key] ?? (p.type === "multi" ? [] :
    ""))]));
}

function unsignedTest(t) {
  const clean = structuredClone(t);
  for (const q of clean.questions)
    for (const p of [q, ...q.parts || []]) {
      delete p.correct;
      delete p.model;
      delete p.rubric;
      delete p.distractors;
    }
  return clean;
}

function draftFile(t) {
  return {
    schema: "folio-draft-v1",
    scope: sessionKey,
    assessment: unsignedTest(t),
    answers: freezeAnswers(t)
  };
}

function validateAnswerValue(p,val) {
  if (p.type==="multi") {
    if (!Array.isArray(val) || !Array.isArray(p.options) ||
        val.some(x=>typeof x!=="string" || !p.options.includes(x)) ||
        new Set(val).size!==val.length) throw Error("Invalid multiple-choice answer for question "+p.label+".");
  } else if (typeof val!=="string" ||
      (p.type==="single" && val && (!Array.isArray(p.options) || !p.options.includes(val)))) {
    throw Error("Invalid answer for question "+p.label+".");
  }
  return structuredClone(val);
}
function validateValues(t,input) {
  if (!responseRecord(input)) throw Error("The backup contains no answers.");
  const parts=leaves(t),expected=new Set(parts.map(p=>p.key)),received=Object.keys(input);
  if (expected.size!==parts.length || received.length!==expected.size ||
      received.some(key=>!expected.has(key)) || parts.some(p=>!Object.hasOwn(input,p.key)))
    throw Error("Backup contains missing or unknown answers. Your existing draft has not been changed.");
  return Object.fromEntries(parts.map(p=>[p.key,validateAnswerValue(p,input[p.key])]));
}
function validateDraftBackup(t,scope,b) {
  if (b?.schema!=="folio-draft-v1" || b.assessment?.id!==t.id || b.scope!==scope ||
      JSON.stringify(unsignedTest(t))!==JSON.stringify(b.assessment))
    throw Error("This backup belongs to a different assessment or version.");
  return validateValues(t,b.answers);
}
// Import is a separate, read-only staging operation. Only the current
// assessment may accept its original frozen candidate; no automatic submit.
let submissionRestoreGeneration=0;
function validateSubmissionBackup(raw,scope,k,t) {
  if (!Array.isArray(raw) || !raw.length)
    throw Error("Choose a Folio unsaved submissions JSON export.");
  const matching=raw.filter(item=>item?.scope===scope && item?.k===k && item?.test?.id===t.id);
  if (matching.length!==1)
    throw Error("The backup must contain exactly one frozen submission for this assessment. Open its original assessment.");
  const candidate=matching[0];
  const fields=["schema","id","k","time","scope","test","answers"];
  if (candidate.schema!=="folio-attempt-v1" || typeof candidate.id!=="string" ||
      Object.keys(candidate).length!==fields.length || fields.some(key=>!Object.hasOwn(candidate,key)) ||
      !candidate.id.startsWith("attempt/"+scope+"/") ||
      !/^[a-zA-Z0-9_-]+$/.test(candidate.id.slice(("attempt/"+scope+"/").length)))
    throw Error("The frozen submission backup is invalid.");
  validateRecoveredAttempt(candidate,candidate.id,scope);
  if (JSON.stringify(candidate.test)!==JSON.stringify(unsignedTest(t)))
    throw Error("The frozen submission belongs to a different assessment version.");
  return structuredClone(candidate);
}
async function restoreSubmissionBackup(file) {
  const workspace=state,scope=sessionKey,t=currentTest(),k=activeKey(),view=state.view;
  if (busy || savingAttempt || !t || !scope || view!=="test" || catalogRestoreError || workspaceRecoveryActive())
    throw Error("Open the original assessment before restoring a frozen submission.");
  const generation=++submissionRestoreGeneration;
  const hash=typeof location==="undefined"?null:location.hash;
  const key=submissionWriteKey(scope,k,t.id);
  const original=failedSubmissionWrites.get(key);
  const owns=()=>generation===submissionRestoreGeneration && workspace===state && scope===sessionKey &&
    currentTest()===t && activeKey()===k && state.view===view &&
    (typeof location==="undefined" || location.hash===hash) &&
    !catalogRestoreError && !workspaceRecoveryActive();
  try {
    const raw=await file.text();
    if (!owns()) return false;
    const candidate=validateSubmissionBackup(JSON.parse(raw),scope,k,t);
    if (original && JSON.stringify(original)!==JSON.stringify(candidate))
      throw Error("A different unsaved frozen submission already exists. Export or resolve it before restoring another.");
    const existing=await Materials.get(candidate.id);
    if (!owns()) return false;
    if (busy || savingAttempt || failedSubmissionWrites.get(key)!==original)
      throw Error("Submission recovery changed while the backup was being read. Select it again.");
    if (existing!=null) {
      if (JSON.stringify(existing)!==JSON.stringify(candidate))
        throw Error("A different frozen submission already owns this ID. No answers were overwritten.");
      // Identical durable record: do not insert or mark it again.
      if (original) failedSubmissionWrites.delete(key);
      retry=null;
      updateSaved();
      toast("This submission is already saved. Open Results to review it.");
      return false;
    }
    if (!confirm("Restore this frozen submission for the current assessment? Only this assessment's backup entry will be staged. Your draft and saved submissions will not change. Select Retry frozen submission to save it.")) return false;
    // Restoring the identical file must not erase a live candidate's
    // insertion baseline or conflict state.
    failedSubmissionWrites.set(key,original||candidate);
    retry=null;
    render();
    updateSaved();
    toast("Frozen submission restored in memory. Retry or download it before leaving Folio.");
    return true;
  } catch (error) {
    if (!owns()) return false;
    throw error;
  }
}
let draftRestoreGeneration=0;
async function restoreDraftBackup(file) {
  const workspace=state,scope=sessionKey,t=currentTest(),view=state.view;
  if (busy || savingAttempt || !t || !scope || catalogRestoreError || workspaceRecoveryActive())
    throw Error("Open the original assessment before restoring a backup.");
  const generation=++draftRestoreGeneration;
  const original=JSON.stringify(freezeAnswers(t));
  const hash=typeof location==="undefined"?null:location.hash;
  const owns=()=>generation===draftRestoreGeneration && workspace===state && scope===sessionKey &&
    t===currentTest() && view===state.view &&
    (typeof location==="undefined" || location.hash===hash) &&
    !catalogRestoreError && !workspaceRecoveryActive();
  let raw;
  try {raw=await file.text();}
  catch(error) {if(!owns())return false;throw error;}
  if(!owns())return false;
  if(busy || savingAttempt || JSON.stringify(freezeAnswers(t))!==original)
    throw Error("The draft changed while the backup was being read. Select the backup again.");
  const vals=validateDraftBackup(t,scope,JSON.parse(raw));
  if(!confirm("Replace this assessment’s current draft with the answers from the backup?"))return false;
  // Validate and confirm everything before touching either storage or memory.
  // Memory owns the complete restored draft even if individual writes fail.
  state.answers[t.id]=vals;
  let restoredToStorage=true;
  for(const [k,v] of Object.entries(vals))
    if(!persistDraftValue(draftPrefix(t)+k,v))restoredToStorage=false;
  save();
  render();
  toast(restoredToStorage && storageOK ? "Answers restored." :
    "Answers restored in memory; some data could not be saved. Download a backup before closing or refreshing.");
  return true;
}

// Reviewed allocation is the score denominator. Legacy summaries without
// markedMax derive coverage only from their saved awarded rows.
function reviewedMarks(result,test) {
  if (!result || !Number.isFinite(result.max) || result.max<=0) return 0;
  if (Number.isFinite(result.markedMax)) return Math.max(0,Math.min(result.max,result.markedMax));
  if (!test || !Array.isArray(result.rows)) return 0;
  return leaves(test).reduce((n,p)=>n+(Number.isFinite(result.rows.find(r=>r.key===p.key)?.earned)?p.marks:0),0);
}
const progressLabels={notStarted:"Not started",ready:"Ready to start",draft:"Draft in progress",
  pending:"Awaiting marking",partial:"Partially marked",full:"Fully marked"};
const lessonStateLabels={notStarted:"Not started",studying:"Studying",assessmentInProgress:"Assessment in progress",submitted:"Submitted",markingPending:"Marking pending",marked:"Marked"};
function courseAssessmentKeys(workspace) {
  if (!workspace.plan) return {lessons:[],mocks:[]};
  return {lessons:(workspace.plan.lessons||[]).map((_,i)=>"lesson-"+i),
    mocks:availableMocks(workspace.plan).map((_,i)=>mockExamKey(i))};
}
function currentHistory() {
  return historyOwner?.workspace===state && historyOwner.scope===sessionKey ? attemptRows : [];
}
function courseProgress(workspace=state,history=currentHistory()) {
  const keys=courseAssessmentKeys(workspace),latest=new Map();
  const allowed=new Set([...keys.lessons,...keys.mocks]);
  for (const a of history) {
    if (!allowed.has(a.k) || !belongsToCurrentAssessment(workspace,a)) continue;
    const prior=latest.get(a.k);
    if (!prior || compareAttemptOrder(a,prior)>0) latest.set(a.k,a);
  }
  const rows=new Map();
  for (const k of allowed) {
    const test=workspace.tests[k],attempt=latest.get(k),cached=test?workspace.results[k]:null;
    const grade=cached && (!attempt || cached.time>attempt.time)?cached:attempt?.result;
    const submitted=Boolean(attempt || cached || (test && ((workspace.submitted||[]).includes(k) ||
      pendingFor(workspace,k,test.id))));
    const reviewed=reviewedMarks(grade,test);
    const answers=test?workspace.answers[test.id]:null;
    const hasDraft=answers && Object.values(answers).some(v=>Array.isArray(v)?v.length>0:typeof v==="string" && v.trim().length>0);
    const status=submitted?(grade && reviewed>0?(reviewed===grade.max?"full":"partial"):"pending"):
      hasDraft?"draft":test||workspace.lessons[k]?"ready":"notStarted";
    const skipped=Array.isArray(workspace.skipped)&&workspace.skipped.includes(k),opened=Array.isArray(workspace.opened)?workspace.opened.includes(k):Boolean(workspace.lessons[k]);
    const stage=test&&attempt&&workspace.retakeFromByTest?.[test.id]===attempt.id?"assessmentInProgress":submitted?(grade?(grade.max>0&&reviewed===grade.max?"marked":"markingPending"):"submitted"):test||hasDraft?"assessmentInProgress":opened?"studying":"notStarted";
    rows.set(k,{key:k,status,stage,skipped,submitted,reviewed});
  }
  const summarize=group=>{
    const counts={total:group.length,submitted:0,full:0,partial:0,pending:0,draft:0,ready:0,notStarted:0};
    for (const k of group) {const r=rows.get(k);counts[r.status]++;if(r.submitted)counts.submitted++;}
    return counts;
  };
  return {rows,lessons:summarize(keys.lessons),mocks:summarize(keys.mocks)};
}
function submittedKeys() {
  return new Set([...courseProgress().rows.values()].filter(r=>r.submitted).map(r=>r.key));
}
const lessonState=(i,ws=state,h=currentHistory())=>{const r=courseProgress(ws,h).rows.get("lesson-"+i);return r?{stage:r.stage,label:lessonStateLabels[r.stage],skipped:r.skipped}:null;};
const nextLessonIndex=(ws=state,from=-1)=>{const ls=ws.plan?.lessons||[],sk=new Set(ws.skipped||[]);for(let i=from+1;i<ls.length;i++)if(!sk.has("lesson-"+i))return i;return ls.length;};
function recommendedLesson(ws=state,h=currentHistory()){
 const ls=ws.plan?.lessons;if(!ls?.length)return -1;
 const rows=courseProgress(ws,h).rows,pick=fn=>ls.findIndex((l,i)=>{const r=rows.get("lesson-"+i);return r&&!r.skipped&&fn(l,r);});
 for(const fn of [(_,r)=>r.stage==="assessmentInProgress",(_,r)=>r.stage==="studying",(l,r)=>!l.supplementary&&r.stage==="notStarted",(l,r)=>l.supplementary&&r.stage==="notStarted",(_,r)=>r.stage==="submitted"||r.stage==="markingPending"]){const i=pick(fn);if(i>=0)return i;}
 return availableMocks(ws.plan).length?ls.length:-1;
}
function progressSummary(counts,label) {
  const percent=counts.total?100*counts.submitted/counts.total:0;
  return '<div class="tally">'+counts.submitted+' / '+counts.total+' '+esc(label)+' assessments submitted</div>'+
    '<div class="progress" role="progressbar" aria-label="'+esc(label)+' submission progress" aria-valuemin="0" aria-valuemax="'+Math.max(1,counts.total)+'" aria-valuenow="'+counts.submitted+'"><span style="width:'+percent+'%"></span></div>'+
    '<p class="caption">'+counts.full+' fully marked · '+counts.partial+' partially marked · '+counts.pending+' awaiting marking</p>'+
    '<p class="caption">'+counts.draft+' drafts in progress · '+counts.ready+' ready to start · '+counts.notStarted+' not started</p>';
}
function currentResultEntries(ws=state) {
  const keys=courseAssessmentKeys(ws);
  return [...keys.lessons,...keys.mocks].filter(k=>ws.tests[k] && ws.results[k])
    .map(k=>[k,ws.results[k]]);
}
function weakTopicsFromResults(ws=state) {
  const by=new Map(),wa=[],pr=new Set(),wk=[];
  let ev=0,pend=0;
  for(const [k,r] of currentResultEntries(ws)){
    const t=ws.tests[k],ps=leaves(t);let lost=false;
    for(const x of [...(r.priorities||[]),...(r.weaknesses||[])])if(typeof x==="string"&&x.trim())pr.add(x);
    if(typeof r.worked==="string"&&r.worked.trim())wk.push({k,title:t.title,text:r.worked});
    (r.rows||[]).forEach((row,i)=>{
      const p=ps[i];if(!p)return;
      if(row.earned===null||!Number.isFinite(row.earned)){pend++;return;}
      ev++;
      const tp=(row.topic||p.topic||t.title).trim(),rec=by.get(tp)||{topic:tp,earned:0,max:0,missed:[]};
      rec.earned+=row.earned;rec.max+=p.marks;
      if(row.earned<p.marks){lost=true;rec.missed.push({k,title:t.title,label:p.label,prompt:p.prompt,earned:row.earned,max:p.marks,feedback:row.feedback||"",model:bundledMemo(t,p.key)||row.model||p.model||""});}
      by.set(tp,rec);
    });
    if(lost)wa.push({k,title:t.title,earned:r.earned,reviewed:reviewedMarks(r,t),max:r.max});
  }
  const weakTopics=[...by.values()].filter(t=>t.earned<t.max).sort((a,b)=>(a.earned/a.max)-(b.earned/b.max)||(b.max-b.earned)-(a.max-a.earned));
  return {evaluated:ev,pending:pend,weakTopics,weakAssessments:wa,priorities:[...pr],worked:wk};
}
function cumulativeReviewed() {
  return currentResultEntries().reduce((n,[k,r])=>[n[0]+(r.earned??0),n[1]+reviewedMarks(r,state.tests[k]),n[2]+r.max],[0,0,0]);
}

function assessmentTools() {
  return '<div class="tools-row">' + localButton("download-txt", "Download TXT") + localButton("download-draft",
      "Download JSON") +
    '<label class="btn alt upload-label">Restore answers<input class="sr" type="file" id="restore-draft" accept=".json"></label>'+
    '<label class="btn alt upload-label">Restore frozen submission<input class="sr" type="file" id="restore-frozen-submission" accept=".json"></label>'+
    localButton("flag-issue", "Flag Issue", "alt flag-btn", 'data-surface="assessment" data-lesson="' + esc(activeKey()) + '"') + '</div>';
}

function assessmentView() {
  const t = state.tests[activeKey()];
  if (t) return renderTest();
  if (!state.plan) return panel("Assessment", '<p>Choose a course scope in Teach to build this assessment.</p>' +
    localButton("to-teach", "Open Teach", "primary"));
  return panel("Assessment", '<p>' + esc(state.plan.lessons[state.current]?.title || "Final mock examination") +
    '</p><div class="actionrow">' + localButton("begin-assessment", "Start Lesson Assessment", "primary") +
    modeTag(isOff()) + '</div>');
}

function showTab(t) {
  tab = t;
  if (!room) return;
  const hash = new URLSearchParams({
    kind: room.kind,
    id: room.id,
    tab: t
  }).toString();
  history.replaceState(null, "", "#" + hash);
}
async function startAssessment(index=state.current,mockIndex=state.mockIndex||0) {
  if (busy || !state.plan) return;
  const request=studyRequest(index,mockIndex), guard=selectionGuardFor(request);
  const {course,k}=request;
  await run("Opening the assessment…",async()=>{
    requireSelection(guard);
    if (!request.mock && !request.workspace.lessons[k]) await ensureLesson(index,request);
    requireSelection(guard);
    await ensureTest(request);
    requireSelection(guard);
    restoreDraft(request.workspace.tests[k]);
    commitStudySelection(request);
    message("You","Start Lesson Assessment · "+(course.lessons[index]?.title||"Mock exam"),
      "start/"+course.id+"/"+k);
    change("test");
  },{selectionGuard:guard});
}

function bundledMemo(t,k) {
  if(typeof SDS600Memo==="undefined" || !t?.id) return null;
  const match=t.id.match(/^pack-sds600-(v2|training|mode-(?:math|python|mcq))\/(lesson-(\d+)|mock(?:-(\d+))?)$/);
  if(!match)return null;
  const mode=match[1], index=Number(match[3]), mock=Number(match[4]||0);
  if(mode==="mode-mcq" || (mode==="training" && match[2].startsWith("lesson")))return null;
  const source=match[2].startsWith("lesson")?SDS600Expanded.lessons[index]:SDS600Expanded.mocks[mode==="mode-python"?1:mock];
  return SDS600Memo.map.get(source?.id)?.[k] || null;
}

function offlineScore(t, a) {
  const objects = markSample(t, a.answers),
    ps = leaves(t);
  return objects.map((r, i) => {
    const p = ps[i],
      objective = p.correct !== undefined;
    if (!answered(a.answers[p.key])) return {
      ...r,
      earned: 0,
      feedback: "Unanswered.",
      model: bundledMemo(t,p.key) || p.model || "Review the related lesson."
    };
    if (!objective) return {
      ...r,
      earned: null,
      feedback: "External marking required for method, explanation or code.",
      model: bundledMemo(t,p.key) || p.model || "Awaiting examiner feedback."
    };
    return r;
  });
}
// The frozen submission intentionally excludes answer keys. Recompute only
// against an exactly matching current assessment. An archive has no reliable
// per-row objective provenance, so conservatively retain its awarded marks.
function protectedFeedbackMarks(workspace,attempt) {
  const test=workspace.tests[attempt.k];
  if (test?.id===attempt.test.id) {
    if (JSON.stringify(unsignedTest(test))!==JSON.stringify(attempt.test))
      throw Error("The assessment content no longer matches this frozen submission.");
    const local=markSample(test,attempt.answers);
    return new Map(leaves(test).filter(p=>p.correct!==undefined)
      .map(p=>[p.key,local.find(r=>r.key===p.key).earned]));
  }
  return new Map((attempt.result?.rows||[])
    .filter(r=>Number.isFinite(r.earned)).map(r=>[r.key,r.earned]));
}
function verifyObjectiveFeedback(workspace,attempt,rows) {
  const locked=protectedFeedbackMarks(workspace,attempt);
  for (const p of leaves(attempt.test)) {
    if (locked.has(p.key) && rows.find(r=>r.key===p.key)?.earned!==locked.get(p.key))
      throw Error("Imported feedback conflicts with a protected mark for question "+p.label+
        ". Keep its score at "+locked.get(p.key)+" / "+p.marks+" and retry. No feedback was applied.");
  }
}
// Validate every returned row before publishing any of the scores.
function validateMarkRows(parts,answers,raw) {
  if (!Array.isArray(raw) || raw.length!==parts.length ||
      new Set(raw.map(r=>r?.key)).size!==parts.length) invalidTutorResponse("marking question keys");
  return parts.map(p=>{
    const r=raw.find(x=>x?.key===p.key);
    if (!responseRecord(r) || !Number.isFinite(r.earned) ||
        typeof r.feedback!=="string" || typeof r.model!=="string" ||
        (r.topic!==undefined && typeof r.topic!=="string")) invalidTutorResponse("marking row");
    if (r.earned<0 || r.earned>p.marks || (!answered(answers[p.key]) && r.earned!==0))
      invalidTutorResponse("mark allocation for question "+p.label);
    return {key:p.key,earned:r.earned,feedback:r.feedback,model:r.model,topic:r.topic||p.topic};
  });
}
function gradeRows(test,answers,raw) {
  return validateMarkRows(leaves(test),answers,raw);
}
function validateMarkInsights(raw) {
  if (!responseRecord(raw) || !responseStrings(raw.strengths) || !responseStrings(raw.weaknesses) ||
      !responseStrings(raw.priorities) || typeof raw.worked!=="string")
    invalidTutorResponse("marking insights");
  return {strengths:raw.strengths,weaknesses:raw.weaknesses,priorities:raw.priorities,worked:raw.worked};
}
// Grade storage belongs to the immutable attempt; presenting it belongs to
// the original route and selection. These are separate authorities.
function gradingRouteOwner() {
  const workspace=state,scope=sessionKey,course=state.plan;
  const hash=typeof location==="undefined"?null:location.hash;
  return ()=>state===workspace && sessionKey===scope && state.plan===course &&
    (typeof location==="undefined" || location.hash===hash);
}
function gradingPresentationOwner() {
  const route=gradingRouteOwner(),view=state.view,current=state.current,
    mockIndex=state.mockIndex,selected=state.selectedAttempt;
  return ()=>route() && state.view===view && state.current===current &&
    state.mockIndex===mockIndex && state.selectedAttempt===selected;
}
function deriveGradeInsights(t,rows,only=null) {
  const ps=leaves(t),s=[],w=[],pr=[];let wk="",pend=false,ev=false;
  rows.forEach((r,i)=>{
    if (only && !only.has(r.key)) return;
    const p=ps[i];
    if (r.earned===null) {pend=true;return;}
    ev=true;
    if (r.earned===p.marks) s.push("Q"+p.label+" ("+p.topic+") · "+r.earned+"/"+p.marks);
    else {w.push("Q"+p.label+" ("+r.earned+"/"+p.marks+"): "+r.feedback);pr.push("Revise Q"+p.label+" ("+p.topic+").");if(!wk&&r.model?.trim())wk=r.model;}
  });
  if (pend) pr.push("Pending written marks: retry marking or export for external feedback.");
  if (!only && ev) {
    if (!s.length) s.push("No full marks on evaluated parts yet.");
    if (!w.length) w.push("No deductions on evaluated parts.");
    if (!pr.length) pr.push("Practise another variation or continue to the next lesson.");
  }
  return {strengths:s,weaknesses:w,priorities:pr,worked:wk};
}
async function gradeAttempt(a) {
  const presentation=gradingPresentationOwner();
  const workspace=state,scope=sessionKey,course=state.plan,t=state.tests[a.k];
  const requireOwner=()=>{
    if(state!==workspace || sessionKey!==scope || state.plan!==course || workspace.tests[a.k]!==t)
      throw Error("The original marking request is no longer active. Reopen the saved submission to retry.");
  };
  if (!t || t.id!==a.test.id) throw Error(
    "The original assessment is archived. Export this saved attempt for external marking.");
  if(JSON.stringify(unsignedTest(t))!==JSON.stringify(a.test))
    throw Error("The assessment content no longer matches this frozen submission.");
  // Re-read on each retry: an earlier tab may have completed more marking.
  const stored=await Materials.get("grade/"+a.id);
  const prior=stored ? validateRecoveredGrade(stored,a) : a.result;
  requireOwner();
  if(prior && prior.markedMax===prior.max)
    return finishGrade(a,prior.rows,{strengths:prior.strengths||[],weaknesses:prior.weaknesses||[],priorities:prior.priorities||[],worked:prior.worked||""},prior,presentation);
  const index=a.k.startsWith("lesson-")?Number(a.k.slice(7)):course.lessons.length;
  // All current formats share deterministic scoring; existing awarded rows
  // remain immutable on retry. Only unresolved written rows go to AI.
  let rows=preserveMarkedRows(prior,offlineScore(t,a));
  let insights=deriveGradeInsights(t,rows);
  if(!isOff(course) && rows.some(r=>r.earned===null)) {
    const pending=new Set(rows.filter(r=>r.earned===null).map(r=>r.key));
    const localKeys=new Set(rows.filter(r=>r.earned!==null).map(r=>r.key));
    const questions=leaves(a.test).filter(p=>pending.has(p.key));
    const answers=Object.fromEntries(questions.map(p=>[p.key,a.answers[p.key]]));
    try {
      const context=await contextFor(index,a.test);
      requireOwner();
      const res=await ask("mark",{...context,questions,answers});
      requireOwner();
      const evaluated=validateMarkRows(questions,answers,res.rows);
      const validInsights=validateMarkInsights(res);
      const byKey=new Map(evaluated.map(r=>[r.key,r]));
      rows=rows.map(r=>pending.has(r.key)?byKey.get(r.key):r);
      const localObj=deriveGradeInsights(t,rows,localKeys);
      const merge=(a,b)=>[...new Set([...a,...b])];
      insights={
        strengths:merge(localObj.strengths,validInsights.strengths),
        weaknesses:merge(localObj.weaknesses,validInsights.weaknesses),
        priorities:merge(localObj.priorities,validInsights.priorities),
        worked:validInsights.worked||localObj.worked
      };
    } catch(error) {
      requireOwner();
      if(prior) throw error;
      // Retain local results and the explicit reason for incomplete marking.
      insights.priorities.unshift("AI marking could not finish: "+errorText(error)+" Retry pending marks or export for external feedback.");
    }
  }
  requireOwner();
  return finishGrade(a,rows,insights,prior,presentation);
}
function guardGradeWrite(a,expected,record) {
  const current=validateRecoveredGrade(record,a);
  if (JSON.stringify(current??null)!==JSON.stringify(expected??null)) {
    const error=Error("Feedback changed in another tab or operation. Existing marks are protected. Retry marking, or back up your draft and reload before importing feedback again.");
    error.code="GRADE_WRITE_CONFLICT";
    throw error;
  }
}
async function finishGrade(a, rows, insights, expected=a.result, presentation=gradingPresentationOwner()) {
  const scope=sessionKey, workspace=state;
  const ps = leaves(a.test),
    markedMax = rows.reduce((n, r, i) => n + (r.earned === null ? 0 : ps[i].marks), 0);
  const result = {
    k: a.k,
    time: a.time,
    answers: a.answers,
    rows,
    earned: rows.reduce((n, r) => n + (r.earned ?? 0), 0),
    max: total(a.test),
    markedMax,
    ...insights
  };
  await Materials.put({
    id: "grade/" + a.id,
    result
  },record=>guardGradeWrite(a,expected,record));
  if (typeof queueCloudPush==="function") queueCloudPush("grade",syncKeyFor("grade/"+a.id),JSON.stringify({id:"grade/"+a.id,result}),{immediate:true});
  a.result = result;
  // Persist the grade regardless of navigation; only update its owning visit.
  if (sessionKey!==scope || state!==workspace || a.scope!==scope) return;
  attemptRows=mergeAttemptHistory([a,...attemptRows.filter(x=>x.id!==a.id)],[]);
  const current=belongsToCurrentAssessment(state,a);
  if (current) refreshLatestMarkedResults(state,attemptRows);
  const showResult=presentation();
  if (showResult) {
    if (current) state.last=a.k;
    state.selectedAttempt = a.id;
  }
  if (pendingFor(state,a.k,a.test.id)===a.id) setPending(state,a.test.id,null);
  if (state.pending?.id === a.id) state.pending = null;
  save();
  message("Tutor", a.test.title + " · " + result.earned + " / " + markedMax + " marked points" + (markedMax <
      result.max ? " · written feedback pending" : "") +
    "\n" + rows.map((r, i) => ps[i].label + ". " + (r.earned ?? "Pending") + " / " + ps[i].marks + " · " + r
      .feedback).join("\n"), "feedback/" + a.id);
  if (!showResult) {
    // Keep the committed grade in history, without changing the learner's
    // destination or starting a new background AI request.
    return;
  }
  change("results");
  if (current && a.k.startsWith("lesson-") && state.plan && !isOff()) {
    const index = nextLessonIndex(state, Number(a.k.slice(7)));
    if (index < state.plan.lessons.length && !state.lessons["lesson-" + index] &&
        (typeof navigator === "undefined" || navigator.onLine !== false)) ensureLesson(index).then(() => {
      if (tab === "results" && state.results[a.k] === result) render();
    }).catch(() => {
      /* The Continue button retries preparation on demand. */ });
  }
}
async function submit() {
  if (savingAttempt || busy) return;
  const t=currentTest();
  if (!t) return;
  const scope=sessionKey, workspace=state, k=activeKey(), route=gradingRouteOwner();
  // Reuse a failed insert even after returning to the room. Never substitute
  // edited draft answers or silently replace a different assessment version.
  const writeKey=submissionWriteKey(scope,k,t.id);
  const retained=failedSubmissionWrites.get(writeKey);
  const snapshot=retained || {schema:"folio-attempt-v1",id:"attempt/"+scope+"/"+uid(),k,time:Date.now(),scope,test:unsignedTest(t),answers:freezeAnswers(t)};
  if (retained && JSON.stringify(retained.test)!==JSON.stringify(unsignedTest(t))) {
    report(Error("The assessment version differs from your unsaved frozen submission. Download it before explicitly discarding it or reopening the original assessment."));
    return;
  }
  let saved=null;
  savingAttempt=true;
  syncUnloadGuard();
  try {
    await run("Saving and marking your submission…", async ()=>{
      if (sessionKey!==scope || state!==workspace || state.tests[k]?.id!==t.id)
        throw Error("The assessment changed. Reopen the original assessment.");
      if (!saved) {
        // History may still be loading after a refresh; do not create a second
        // attempt before resolving its existing pending snapshot.
        let pending,previous;
        try {
          await requireRecoveredHistory(scope,workspace);
          if (sessionKey!==scope || state!==workspace || state.tests[k]?.id!==t.id)
            throw Error("The original assessment is no longer active.");
          pending=pendingFor(workspace,k,t.id);
          previous=pending ? await Materials.get(pending) : null;
          if (pending && (!previous || previous.id!==pending || previous.test?.id!==t.id || previous.scope!==scope)) {
            historyLoad=null;
            throw Error("The saved submission could not be verified. Your draft is unchanged. Back up your answers or retry recovery.");
          }
          if (previous) validateRecoveredAttempt(previous,pending,scope);
        } catch(error) {
          // Preserve the click-time answers even when history recovery fails
          // before any insert. A later visit must not freeze an edited draft.
          if (!failedSubmissionWrites.has(writeKey)) {
            failedSubmissionWrites.set(writeKey,snapshot);
            preflightSubmissionCandidates.add(snapshot);
            updateSaved();
          }
          throw error;
        }
        if (previous) {
          const candidate=failedSubmissionWrites.get(writeKey);
          if (candidate && (previous.id!==candidate.id ||
              JSON.stringify(previous)!==JSON.stringify(candidate))) {
            if (!preflightSubmissionCandidates.has(candidate)) {
              submissionHistoryConflicts.add(candidate);
              throw Error("A different submission is already pending. Your unsaved frozen submission is protected; download it and resolve the pending submission before retrying.");
            }
            // Resume the authoritative earlier attempt as before. Do not
            // discard the uninserted candidate or substitute its answers.
            toast("An earlier submission was recovered. Your unsaved frozen answers remain available to download or retry after marking.");
          }
          saved=previous;
        } else {
          // Once insertion is attempted, use the stricter conflict rule.
          preflightSubmissionCandidates.delete(snapshot);
          failedSubmissionWrites.set(writeKey,snapshot);
          updateSaved();
          if (!submissionInsertBaselines.has(snapshot))
            submissionInsertBaselines.set(snapshot,attemptRows.filter(a=>a.test.id===t.id).map(a=>a.id));
          try {
            saved=await persistFrozenAttempt(snapshot,submissionInsertBaselines.get(snapshot));
          } catch(error) {
            if (error.code==="SUBMISSION_HISTORY_CONFLICT") {
              submissionHistoryConflicts.add(snapshot);
              if (state===workspace && sessionKey===scope) historyLoad=null;
            }
            throw error;
          }
        }
        if (failedSubmissionWrites.get(writeKey)?.id===saved.id) {
          failedSubmissionWrites.delete(writeKey);
          updateSaved();
        }
        // Storage may complete after the original visit has been replaced.
        if (sessionKey!==scope || state!==workspace || state.tests[k]?.id!==t.id)
          throw Error("The submission was saved in its original workspace. Reopen that workspace to recover it.");
        attemptRows=mergeAttemptHistory([saved,...attemptRows.filter(x=>x.id!==saved.id)],[]);
        setPending(state,t.id,saved.id);
        if(state.pending?.k===k) state.pending=null;
        if (route()) state.selectedAttempt=saved.id;
        state.submitted=[...new Set([...(state.submitted||[]),saved.k])];
        save();
        message("You",makeBackup(saved.test,saved.answers),saved.id);
        progress("Submission saved. Marking your answers…");
      }
      // A completed insert is recoverable from history. Do not start
      // inference when the learner has already requested another route.
      if (route()) await gradeAttempt(saved);
    },{operationGuard:route});
  } finally {
    savingAttempt=false;
    updateSaved();
  }
}

async function reviewConflictingSubmission() {
  const candidate=currentFailedSubmission(),workspace=state,scope=sessionKey;
  if (busy || savingAttempt || !candidate || !submissionHistoryConflicts.has(candidate) ||
      catalogRestoreError || workspaceRecoveryActive()) return false;
  const presentation=gradingPresentationOwner();
  const owns=()=>presentation() && currentFailedSubmission()===candidate;
  return run("Recovering saved submission history…",async()=>{
    if (!owns()) return;
    const recovered=await hydrateDrafts({preserveHistory:true});
    if (!owns()) return;
    if (!recovered) throw Error("Saved submission history could not be recovered. Your frozen answers are still protected.");
    const latest=currentHistory().filter(a=>a.k===candidate.k && a.test.id===candidate.test.id)
      .sort((a,b)=>compareAttemptOrder(b,a))[0];
    if (!latest) throw Error("No matching saved submission is available. Download your frozen answers before resolving the conflict.");
    state.selectedAttempt=latest.id;
    state.last=latest.k;
    change("results");
    toast("Saved submission opened for review. Your unsaved frozen answers remain available to download.");
  },{operationGuard:owns});
}

function resultDetail(q,row,ans,live,memo,lessonKey="") {
  const fb=(l,t)=>'<p class="feedback"><b>'+l+'</b>\n'+esc(t)+'</p>';
  const corr=row?.correct||(live?.correct!==undefined?[live.correct].flat().join(" | "):"");
  const mod=memo||row?.model||live?.model||"";
  const aw=row?.earned!=null?row.earned+" awarded":"Pending";
  return '<details><summary>'+esc(q.label+". "+q.prompt)+' · '+esc(row?.earned??"Pending")+' / '+q.marks+'</summary>'+
    (q.stem&&q.stem!==q.prompt?fb("Question context",q.stem):"")+
    fb("Your submitted answer",[ans].flat().join(" | ")||"[Unanswered]")+
    fb("Marks",aw+" / "+q.marks+" available")+
    (corr?fb("Correct answer",corr):"")+
    fb(row&&row.earned!==null&&row.earned<q.marks?"Feedback & reason for deduction":"Feedback",
      row?row.feedback:"Marking pending — retry marking or use external marking options below.")+
    (mod?fb(choiceTypes.includes(q.type)?"Explanation":"Model solution",mod):"")+
    '<div class="actions">'+localButton("flag-issue","Flag Issue","alt flag-btn",'data-surface="results" data-lesson="'+esc(lessonKey)+'" data-question="'+esc(q.key)+'"')+'</div></details>';
}
function historyView() {
  if (!attemptRows.length) {
    return resultList().length ? renderResults() : panel("Results",
      "<p>Your submissions and feedback will appear here.</p>");
  }
  const a = attemptRows.find(x => x.id === state.selectedAttempt) || attemptRows[0],
    r = a.result,
    p = leaves(a.test);
  const picker =
    '<label class="formlabel" for="attempt-picker">Submission history</label><select class="sel" id="attempt-picker">' +
    attemptRows.map(x => '<option value="' + esc(x.id) + '" ' + (x.id === a.id ? "selected" : "") + '>' + esc(x.test
      .title + " · " + new Date(x.time).toLocaleString()) + '</option>').join("") + '</select>';
  const sum = cumulativeReviewed();
  const reviewed=reviewedMarks(r,a.test),progress=courseProgress();
  const current=belongsToCurrentAssessment(state,a);
  const liveLeaves=current?leaves(state.tests[a.k]):null;
  const weak = r ? p.filter((q,i)=>r.rows[i]?.earned!==null && r.rows[i]?.earned<q.marks) : [];
  const revision = weak.length ? panel("Targeted revision", "<p>Revisit these parts before retaking; you may continue to the next lesson.</p>"+simpleList(weak.map(q=>q.label+". "+q.prompt))+'<div class="actions">'+localButton("tab","Open adaptive revision","alt",'data-id="revision"')+'</div>') : "";
  const score = r ? (reviewed>0 && reviewed===r.max ? '<div class="score">'+r.earned+' / '+r.max+' · '+Math.round(r.earned/r.max*100)+'%</div>' :
    reviewed>0 ? '<h3>'+r.earned+' / '+reviewed+' marked points · '+Math.round(r.earned/reviewed*100)+'% provisional · '+(r.max-reviewed)+' marks await review</h3>' :
    '<h3>'+(isOff()?'Submitted for external marking':'Marking pending')+' · '+r.max+' marks await review</h3>') :
    '<h3>Submission saved · marking pending · '+total(a.test)+' marks await review</h3>';
  const details = p.map((q, i) => resultDetail(q, r?.rows[i], a.answers[q.key], liveLeaves?.[i], bundledMemo(a.test, q.key), a.k)).join("");
  const canRetryPartial=current && r && r.markedMax<r.max && !isOff();
  const next = current && a.k.startsWith("lesson-") ? nextLessonIndex(state, Number(a.k.slice(7))) : null;
  const fms=(state.files||[]).filter(f=>f.role==="Marking memorandum"),pms=state.plan?.memos||[];
  const memoBox=fms.length||pms.length?panel("Available marking memoranda",(fms.length?'<div class="actions">'+fms.map(f=>localButton("open-memo","Open "+f.name,"alt",'data-id="'+esc(f.id)+'"')).join("")+'</div>':"")+pms.map(memoView).join("")):"";
  return hero("Submission feedback", a.test.title) + panel("", score + picker +
      '<p class="caption">Cumulative marked points (latest graded submission per assessment): ' + sum[0] + ' / ' +
      sum[1] + ' marked points' + (sum[1] ? ' (' + Math.round(sum[0]/sum[1]*100) + '%' + (sum[1]<sum[2] ? ' provisional' : '') + ')' : '') +
      '; '+sum[1]+' of '+sum[2]+' possible marks reviewed' + (sum[2]>sum[1] ? ' ('+(sum[2]-sum[1])+' pending)' : '') + '.</p>') +
    (current && a.k.startsWith("lesson-") && next!==null && state.lessons["lesson-" + next] ? nextPreview(r || {
      k: a.k
    }) : "") + panel("Question by question", '<div class="review">' + details + '</div>') + memoBox +
    panel("Current course progress",progressSummary(progress.lessons,"Lesson")+progressSummary(progress.mocks,"Mock exam"))+
    revision + (r ? panel("Revision feedback", '<h3>Strengths</h3>' + simpleList(r.strengths) + '<h3>Weaknesses to revisit</h3>' +
      simpleList(r.weaknesses) + '<h3>Recommended revision</h3>' + simpleList(r.priorities) + (r.worked ? '<p class="feedback">' + esc(r
      .worked) + '</p>' : "")) : "") +
    panel("", '<div class="tools-row">' + localButton("export-attempt", "Export frozen submission") + localButton(
        "export-marking-text", "Export for ChatGPT") +
      '<label class="btn alt upload-label">Import feedback<input class="sr" id="import-feedback" type="file" accept=".json"></label>' +
      (!r && current ? localButton("retry-mark", "Retry marking (Live AI)", "primary") : canRetryPartial ? localButton("retry-mark","Retry pending marks (Live AI)","primary") : "") + (current ? localButton("retake",
      "Retake assessment") : '<p class="caption">Archived assessment · export or import feedback for the original attempt.</p>') +
      localButton("flag-issue", "Flag Issue", "alt flag-btn", 'data-surface="results" data-lesson="' + esc(a.k) + '"') +
      (next !== null ? localButton("next-lesson", next < state.plan.lessons.length ?
        "Continue to next lesson" : "Open mock exams", "primary", 'data-index="' + next + '"') : "") + '</div>');
}

function chosenAttempt() {
  return attemptRows.find(x => x.id === state.selectedAttempt) || attemptRows[0];
}
async function requestRetake(at) {
  if (busy || savingAttempt || catalogRestoreError || workspaceRecoveryActive()) return;
  if (!at || !belongsToCurrentAssessment(state,at))
    throw Error("This assessment is archived. Export its original submission instead.");
  const workspace=state,scope=sessionKey,test=workspace.tests[at.k];
  const presentation=gradingPresentationOwner();
  const owns=()=>presentation() && workspace.tests[at.k]===test && chosenAttempt()?.id===at.id;
  const key=submissionWriteKey(scope,at.k,at.test.id);
  const requireNoCandidate=()=>{
    if (failedSubmissionWrites.has(key))
      throw Error("Download and resolve the unsaved frozen submission for this assessment before starting a retake.");
  };
  requireNoCandidate();
  const seen=new Set(attemptRows.filter(a=>a.test.id===at.test.id).map(a=>a.id));
  return run("Checking saved assessment history…",async()=>{
    if (!owns()) return;
    requireNoCandidate();
    const recovered=await hydrateDrafts({preserveHistory:true});
    if (!owns()) return;
    if (!recovered) throw Error("Saved submission history could not be recovered. Your draft and previous attempts are unchanged.");
    requireNoCandidate();
    const history=currentHistory().filter(a=>a.test.id===at.test.id);
    if (history.some(a=>!seen.has(a.id))) {
      const latest=[...history].sort((a,b)=>compareAttemptOrder(b,a))[0];
      state.selectedAttempt=latest.id;
      toast("A newer submission was recovered. Review the saved history and select Retake again if intended.");
      return;
    }
    if (!history.some(a=>a.id===at.id))
      throw Error("The selected submission could not be recovered. Reopen Results before starting a retake.");
    setAssessmentKey(at.k);
    startRetake(state,at,history);
    change("test");
    toast("Previous attempt preserved. Edit the draft and submit a new attempt.");
  },{operationGuard:owns});
}
const memoView=m=>'<details><summary>'+esc(m.name+(m.linkedTest?" ("+m.linkedTest+")":""))+'</summary><p class="feedback">'+esc(m.text)+'</p></details>';
async function buildPortablePack(){
  const p=pack||state.plan,cp=(s,ks)=>{const o={};for(const k of ks.split(" "))if(s[k])o[k]=s[k];return o;};
  if(pack)return schemaPack({schema:"folio-pack-v1",...cp(p,"subject format training sources lessons memos"),mocks:p.mocks||(p.mock?[p.mock]:[])});
  const ls=(p?.lessons||[]).flatMap((_,i)=>{const k="lesson-"+i,l=state.lessons[k],q=state.tests[k]?.questions;return l?.sections?.length?[{id:k,topics:[],refs:[],...cp(l,"title chapter difficulty topics refs prerequisites supplementary sections"),...(q?.length?{questions:q}:{})}]:[];});
  if(!ls.length)throw Error("Save a lesson first.");
  const ms=availableMocks(p).flatMap((_,i)=>{const k=mockExamKey(i),t=state.tests[k];return t?.questions?.length?[{id:k,...cp(t,"title prepMode timeLimitMinutes training questions")}]:[];});
  const memos=[];
  for(const f of (state.files||[]).filter(x=>x.role==="Marking memorandum")){try{const r=typeof Materials!=="undefined"?await Materials.get(f.id):null,text=(r?.units||[]).map(u=>u.ref+": "+u.text).join("\n\n").slice(0,40000),lt=state.files.find(x=>x.id===f.memoFor)?.name;if(text.trim())memos.push({name:f.name,text,...(lt?{linkedTest:lt}:{})});}catch{}}
  return schemaPack({schema:"folio-pack-v1",subject:p.subject||scopeTitle(),format:p.format||"Offline pack",training:true,sources:(state.files||[]).map(f=>[f.name,f.role]),lessons:ls,mocks:ms,...(memos.length?{memos}:{})});
}
async function assessmentAction(a, el) {
  const t = currentTest();
  if (a === "download-txt") download("folio-answers.txt", makeBackup(t, answersFor(t.id)));
  if (a === "download-draft") download("folio-answers.json", JSON.stringify(draftFile(t), null, 2),
    "application/json");
  if (a === "begin-assessment") await startAssessment();
  if (a === "export-pack") download("folio-study-pack.json", JSON.stringify(await buildPortablePack(), null, 2), "application/json");
  if (a === "export-attempt") download("folio-submission.json", JSON.stringify(chosenAttempt(), null, 2),
    "application/json");
  if (a === "export-marking-text") {
    const at = chosenAttempt();
    const locked=protectedFeedbackMarks(state,at);
    download("folio-marking.txt", makeBackup(at.test, at.answers) +
      "\n\nReturn JSON with schema folio-feedback-v1, attemptId " + at.id +
      ", rows [{key, earned, feedback, model}], strengths, weaknesses, priorities and worked.\nKeys: " + leaves(
        at.test).map(p => p.label + "=" + p.key).join(", ") +
      (locked.size ? "\nKeep these protected earned scores exactly as listed: " +
        [...locked].map(([key,earned])=>key+"="+earned).join(", ") : "") +
      (!belongsToCurrentAssessment(state,at) ? "\nArchived assessment: original answer keys are unavailable. Previously awarded marks are protected; pending marks require external review." : ""));
  }
  if (a === "retry-mark") {
    const saved = chosenAttempt();
    if (!saved || !belongsToCurrentAssessment(state,saved)) throw Error("Select a current saved submission to retry.");
    const presentation=gradingPresentationOwner();
    await run("Marking the frozen answers…", () => gradeAttempt(saved),{operationGuard:presentation});
  }
  if (a === "retake") await requestRetake(chosenAttempt());
  if (a === "next-lesson") {
    const i = Number(el.dataset.index);
    if (i >= state.plan.lessons.length) navigate(room.kind,room.id,"mock-exams");
    else await openLesson(i);
  }
  if (a === "mock-paper") {
    const index=Number(el.dataset.index),request=studyRequest(state.plan.lessons.length,index);
    // A completed paper opens its existing result unless an explicit retake
    // of that attempt is in progress. Never generate another paper on review.
    const latest=currentHistory().filter(a=>a.k===request.k && belongsToCurrentAssessment(state,a))
      .sort((a,b)=>compareAttemptOrder(b,a))[0];
    if(latest?.result && state.retakeFromByTest?.[latest.test.id]!==latest.id){
      commitStudySelection(request);
      state.selectedAttempt=latest.id;
      state.last=request.k;
      change("results");
    }else await startAssessment(request.index,index);
  }
}

function setAssessmentKey(k) {
  if (k.startsWith("lesson-")) state.current = Number(k.slice(7));
  else {
    state.current = state.plan.lessons.length;
    state.mockIndex = Number(k.split("-")[1] || 0);
  }
}
document.addEventListener("change", async e => {
  const el = e.target;
  try {
    if (el.id === "attempt-picker") {
      state.selectedAttempt = el.value;
      save();
      render();
    }
    if (el.id === "restore-draft" && el.files.length) {
      const file=el.files[0];
      el.value="";
      await restoreDraftBackup(file);
    }
    if (el.id === "restore-frozen-submission" && el.files.length) {
      const file=el.files[0];
      // Permit retrying the same file after a read or validation failure.
      el.value="";
      await restoreSubmissionBackup(file);
    }
    if (el.id === "import-feedback" && el.files.length) {
      const file=el.files[0];
      el.value="";
      const scope=sessionKey, workspace=state, a=chosenAttempt(),presentation=gradingPresentationOwner();
      if (busy || !a || a.scope!==scope) throw Error("Select a saved submission before importing feedback.");
      const b=JSON.parse(await file.text());
      if (!presentation() || chosenAttempt()!==a) return;
      if (busy) throw Error("Another operation is running. Retry feedback import.");
      if (b?.schema !== "folio-feedback-v1" || a.id !== b.attemptId) throw Error(
        "Feedback must match this submission ID.");
      const rows = gradeRows(a.test, a.answers, b.rows);
      verifyObjectiveFeedback(workspace,a,rows);
      const archived=!belongsToCurrentAssessment(workspace,a);
      if (!confirm("Apply this feedback to the selected submission?" +
        (archived ? " Original answer keys are unavailable; previously awarded marks stay unchanged. New marks are externally assessed." : ""))) return;
      await finishGrade(a, rows, {
        strengths: list(b.strengths),
        weaknesses: list(b.weaknesses),
        priorities: list(b.priorities),
        worked: typeof b.worked === "string" ? b.worked : ""
      },a.result,presentation);
    }
  } catch (e) {
    report(e);
  }
});

function schemaPack(x) {
  if (x?.schema !== "folio-pack-v1" || typeof x.subject !== "string" || !x.subject.trim() || !Array.isArray(x
      .lessons) || !x.lessons.length || !Array.isArray(x.mocks)) throw Error(
    "Choose a folio-pack-v1 JSON file with lessons and mock assessments.");
  const validSet = (qs,training=false) => {
    if (!Array.isArray(qs) || !qs.length) throw Error("Every assessment needs questions.");
    const ids = new Set();
    const safeId = s => typeof s === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(s) && !["__proto__", "constructor",
      "prototype"
    ].includes(s);
    for (const q of qs) {
      if (!safeId(q?.id) || ids.has(q.id) || typeof q.prompt !== "string" || !q.prompt.trim()) throw Error(
        "Invalid or repeated question ID or prompt.");
      ids.add(q.id);
      const parts = q.parts || [q],
        seen = new Set();
      if (!Array.isArray(parts) || !parts.length) throw Error("Empty subquestion group.");
      for (const p of parts) {
        if (!safeId(p.id) || seen.has(p.id) || typeof p.prompt !== "string" || !questionTypes.includes(p.type) ||
          !Number.isSafeInteger(p.marks) || p.marks < 1) throw Error("Invalid assessment field or marks.");
        seen.add(p.id);
        if (training) validateTrainingPart(p);
        if (choiceTypes.includes(p.type) && (!Array.isArray(p.options) || list(p.options).length !== p.options
            .length || new Set(p.options).size < 2 || new Set(p.options).size !== p.options.length)) throw Error(
          "Invalid choice options.");
        if (p.distractors !== undefined) {
          if (!choiceTypes.includes(p.type) || !responseRecord(p.distractors) ||
            Object.entries(p.distractors).some(([k, v]) => !p.options.includes(k) || !responseText(v)))
            throw Error("Invalid distractor explanations.");
        }
        if (p.correct !== undefined) {
          if (p.type === "multi" ? (!Array.isArray(p.correct) || !p.correct.length || p.correct.some(v => !p
              .options.includes(v)) || new Set(p.correct).size !== p.correct.length) : p.type === "single" ? !p
            .options.includes(p.correct) : typeof p.correct !== "number" || !Number.isFinite(p.correct))
          throw Error("Invalid objective answer key.");
        }
      }
    }
  };
  for (const l of x.lessons) {
    if (typeof l.title !== "string" || !Array.isArray(l.sections) || !l.sections.length || l.sections.some(s =>
        typeof s?.title !== "string" || typeof s.text !== "string" || (s.table && !Array.isArray(s.table))))
    throw Error("A lesson is missing its teaching sections.");
    if (l.topics && !Array.isArray(l.topics) || l.refs && !Array.isArray(l.refs)) throw Error(
      "References and topics must be lists.");
    for (const section of l.sections) {
      if (section.table && section.table.some(row => !Array.isArray(row) || row.some(cell => !["number", "string"]
          .includes(typeof cell)))) throw Error("A section table contains an invalid row.");
      if (section.explorer && (!Array.isArray(section.explorer.steps) || !section.explorer.steps.length || section
          .explorer.steps.some(step => typeof step?.label !== "string" || typeof step.detail !== "string")))
      throw Error("Invalid interactive example.");
      if (section.kind !== undefined || section.definition !== undefined || section.output !== undefined ||
          section.expandables !== undefined || section.visual !== undefined)
        validateTeachingResponse({sections:[section]});
    }
    if (l.questions !== undefined) validSet(l.questions,x.training===true);
  }
  for (const t of x.mocks) {
    if (typeof t.title !== "string") throw Error("A mock exam needs a title.");
    if (t.timeLimitMinutes !== undefined && !validMins(t.timeLimitMinutes)) throw Error("Invalid time limit.");
    validSet(t.questions);
  }
  if (x.memos !== undefined && (!Array.isArray(x.memos) || x.memos.some(m => !responseRecord(m) || !responseText(m.name) || typeof m.text !== "string")))
    throw Error("Invalid memoranda.");
  return x;
}
async function registerPackImport(item,owner) {
  item.check?.();
  requireUploadCatalog(owner,"");
  const {id}=item;
  if (owner.packs.some(p=>p.id===id) || owner.folders.some(f=>f.id===id))
    throw Error("Study pack ID already exists. Choose the file again.");
  if (!item.pack) {
    if (typeof item.file?.size==="number" && item.file.size>16*1024*1024)
      throw Error(item.file.name+" exceeds the 16 MB per-file limit ("+(item.file.size/1048576).toFixed(1)+" MB).");
    if (item.file?.name && !item.file.name.toLowerCase().endsWith(".json"))
      throw Error("Unsupported study pack format. Choose a .json folio-pack-v1 file.");
    item.pack=schemaPack(JSON.parse(await item.file.text()));
    item.meta={id,name:item.pack.subject};
  }
  item.check?.();
  requireUploadCatalog(owner,"");
  const key="pack/"+id;
  if (item.stored && item.storedOwner!==owner) {
    const record=await Materials.get(key);
    item.check?.();
    requireUploadCatalog(owner,"");
    if (record?.id!==key || JSON.stringify(record.pack)!==JSON.stringify(item.pack))
      throw Error("The stored study pack could not be verified. Download the original file before discarding this import.");
    item.storedOwner=owner;
  }
  if (!item.stored)
    await recoverImportInsert(item,owner,{id:key,pack:item.pack},
      current=>JSON.stringify(current.pack)===JSON.stringify(item.pack),
      ()=>{item.check?.();requireUploadCatalog(owner,"");});
  // A route change after commit pauses registration, not the durable blob.
  item.check?.();
  try {
    requireUploadCatalog(owner,"");
    if (owner.packs.some(p=>p.id===id) || owner.folders.some(f=>f.id===id))
      throw Error("Study pack ID already exists.");
    owner.packs.push(item.meta);
    try {catalogSave();}
    catch(error) {
      const index=owner.packs.indexOf(item.meta);
      if(index!==-1) owner.packs.splice(index,1);
      throw error;
    }
    if (typeof queueCloudPush==="function") queueCloudPush("pack",key,JSON.stringify({id:key,pack:item.pack}),{immediate:true});
  } catch(error) {
    if (!item.retainOnRollback && canRollbackImport(owner,"pack",id)) {
      try {
        await Materials.remove(key,()=>guardImportRollback(owner,"pack",id));
        item.stored=false;
      } catch(cleanupError) {
        throw Error("Could not register the study pack; rollback also failed. Retry to register the same stored pack. "+
          errorText(error)+" ("+errorText(cleanupError)+")");
      }
    }
    throw Error("Could not register the study pack. Retry this import. "+errorText(error));
  }
}
async function resumePackImport(item=pendingPackImport) {
  if (busy || !item || pendingPackImport!==item || catalogRestoreError ||
      workspaceRecoveryActive() || catalogWriteConflict) return;
  const owner=catalog,workspace=state,scope=sessionKey,originHash=location.hash;
  const owns=()=>pendingPackImport===item && catalog===owner && state===workspace &&
    sessionKey===scope && location.hash===originHash && !catalogRestoreError && !workspaceRecoveryActive();
  const check=()=>{
    if (!owns()) throw Error("Study pack import paused. Retry from Unsaved changes.");
    requireUploadCatalog(owner,"");
  };
  return run("Importing your study pack…",async()=>{
    check();
    item.check=check;
    try {await registerPackImport(item,owner);}
    finally {delete item.check;}
    const open=owns();
    pendingPackImport=null;
    if (open) location.hash=new URLSearchParams({kind:"pack",id:item.id,tab:"teach"}).toString();
    toast("Study pack imported.");
  },{operationGuard:owns}).finally(()=>updateSaved());
}
async function importPack(file) {
  if (!file || busy || catalogRestoreError || workspaceRecoveryActive()) return;
  if (pendingPackImport) {
    toast("Finish or discard the unfinished study pack import before choosing another file.");
    return;
  }
  pendingPackImport={id:uid(),file,pack:null,meta:null,stored:false};
  updateSaved();
  return resumePackImport();
}
function discardPackImport() {
  if (busy || !pendingPackImport) return false;
  // Forget only this page's candidate; never delete a durable pack here.
  pendingPackImport=null;
  retry=null;
  updateSaved();
  return true;
}

function visualSection(s) {
  let out = s.math ? '<div class="formula" role="math">' + esc(s.math) + '</div>' : "";
  if (s.mathLayout === "sample-variance") {
    out =
      '<math display="block" aria-label="Sample variance equals the sum of squared deviations divided by n minus one"><mrow><msup><mi>s</mi><mn>2</mn></msup><mo>=</mo><mfrac><mrow><mo>∑</mo><msup><mrow><mo>(</mo><msub><mi>x</mi><mi>i</mi></msub><mo>−</mo><mover><mi>x</mi><mo>¯</mo></mover><mo>)</mo></mrow><mn>2</mn></msup></mrow><mrow><mi>n</mi><mo>−</mo><mn>1</mn></mrow></mfrac></mrow></math>' +
      out;
  }
  if (s.simulation === "population") out +=
    '<figure class="population"><b>Population · 1,000 students</b><div aria-hidden="true">' + Array.from({
      length: 50
    }, (_, i) => '<i class="' + (i < 5 ? "selected" : "") + '"></i>').join("") +
    '</div><figcaption>Each dot represents 20 students. The 5 highlighted dots represent the sample of 100 surveyed students.</figcaption></figure>';
  if (s.simulation === "outlier") out +=
    '<div class="sim"><label for="outlier">Largest observation</label><input id="outlier" type="range" min="4" max="100" value="18"><output id="outlier-value"></output></div>';
  return out;
}

function updateOutlier() {
  if ($("#outlier")) {
    const x = Number($("#outlier").value);
    $("#outlier-value").textContent = "2, 3, 3, 4, " + x + "  ·  Mean " + ((12 + x) / 5).toFixed(1) +
      "  ·  Median 3";
  }
}
