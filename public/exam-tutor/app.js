"use strict";
const icons = {
  check: "M5 12l4 4L19 6",
  shield: "M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M8 12l3 3 5-6",
  book: "M3 4h7l2 2 2-2h7v14h-7l-2 2-2-2H3z M12 6v14",
  files: "M7 4h9l4 4v12H7z M15 4v5h5 M4 7v14",
  map: "M3 5l6-2 6 2 6-2v15l-6 3-6-3-6 3z M9 3v15 M15 5v16",
  study: "M4 18l3-8L17 2l5 5-10 10z M7 10l5 7",
  chart: "M4 3v17h17 M8 16v-4 M13 16V8 M18 16V5",
  chat: "M3 4h18v13H9l-5 4v-4H3z M7 9h10 M7 12h6",
  lock: "M6 10h12v10H6z M8 10V7a4 4 0 018 0v3",
  copy: "M8 8h12v13H8z M5 16H3V3h12v2",
  send: "M3 10l18-7-7 18-3-8z M11 13l10-10",
  upload: "M12 16V3 M7 8l5-5 5 5 M4 16v5h16v-5",
  list: "M4 5h3v3H4z M10 6h10 M4 12h3v3H4z M10 13h10 M10 19h10",
  arrow: "M4 12h15 M14 6l6 6-6 6",
  bulb: "M8 16c0-3-3-3-3-7a7 7 0 0114 0c0 4-3 4-3 7z M9 19h6 M10 22h4"
};
const icon = (n, cls = "") => '<svg class="icon ' + cls +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  icons[n] + '"/></svg>';
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
} [c]));
const $ = s => document.querySelector(s);
const list = v => Array.isArray(v) ? v.filter(x => typeof x === "string" && x.trim()) : [];
const uid = () => crypto.randomUUID();
let sessionKey = "";
const fresh = () => ({
  view: "materials",
  ready: true,
  files: [],
  notes: "",
  plan: null,
  current: 0,
  lessons: {},
  tests: {},
  answers: {},
  results: {},
  pendingByTest: {},
  retakeFromByTest: {},
  chats: [],
  last: null
});
let state = fresh(),
  storageOK = true;
let catalogChecked=false;
// Retain failed workspace writes separately from per-answer draft failures.
// Each entry owns a detached snapshot; returning to a room creates a new visit.
const failedWorkspaceWrites=new Map();
const observedWorkspaceBytes=new Map();
const workspaceWriteConflicts=new Set();
let catalogWriteConflict=null;
// Only the active failed restoration owns this write guard.
let workspaceRestoreError = null;
let catalogRestoreError = null;
const workspaceRecoveryActive = () => workspaceRestoreError !== null &&
  workspaceRestoreError.key === sessionKey;

function validateWorkspaceRecord(record) {
  const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const invalid = () => { throw Error("The saved workspace has an invalid structure."); };
  if (!isRecord(record)) invalid();
  // Old workspace versions may omit fields. Reject incompatible shapes,
  // but keep unknown fields and existing IDs intact.
  for (const key of ["lessons","tests","answers","results","pendingByTest","retakeFromByTest","goal","revisionGuide"])
    if (Object.hasOwn(record,key) && !isRecord(record[key])) invalid();
  for (const key of ["files","chats","opened","skipped"])
    if (Object.hasOwn(record,key) && !Array.isArray(record[key])) invalid();
  if (Object.hasOwn(record,"current") && (!Number.isSafeInteger(record.current) || record.current<0)) invalid();
  if (record.plan != null && (!isRecord(record.plan) || !Array.isArray(record.plan.lessons))) invalid();
  if (record.tests && Object.values(record.tests).some(t=>!isRecord(t) || typeof t.id!=="string" || !Array.isArray(t.questions))) invalid();
  return record;
}
let busy = "",
  problem = "",
  retry = null,
  toastTimer;
let toastMessages=[];

function save() {
  if (catalogRestoreError || workspaceRecoveryActive()) {
    storageOK=false;
    updateSaved();
    return;
  }
  if (!sessionKey) {
    storageOK=true;
    updateSaved();
    return;
  }
  const snapshot={...state,answers:undefined,files:undefined};
  try {
    const next=JSON.stringify(snapshot);
    if (observedWorkspaceBytes.has(sessionKey)) {
      const current=localStorage.getItem(sessionKey);
      if (current!==observedWorkspaceBytes.get(sessionKey) && current!==next) {
        workspaceWriteConflicts.add(sessionKey);
        throw Error("Workspace changed in another tab.");
      }
    }
    localStorage.setItem(sessionKey,next);
    if (observedWorkspaceBytes.has(sessionKey)) observedWorkspaceBytes.set(sessionKey,next);
    workspaceWriteConflicts.delete(sessionKey);
    failedWorkspaceWrites.delete(sessionKey);
    storageOK=true;
    if (typeof queueCloudPush==="function") queueCloudPush("workspace",syncKeyFor(sessionKey),next);
  } catch {
    failedWorkspaceWrites.set(sessionKey,structuredClone(snapshot));
    storageOK=false;
  }
  updateSaved();
}
// Page-owned upload batch survives visit replacement, never browser exit.
let pendingUpload=null,pendingPackImport=null;
function savedStatus() {
  if (workspaceRecoveryActive() || catalogRestoreError!==null)
    return {text:"Restore failed · original protected",ok:false};
  if (catalogWriteConflict || workspaceWriteConflicts.size)
    return {text:"Save conflict · back up changes",ok:false};
  if (failedSubmissionWrites.size)
    return {text:"Submission save unverified · back up submission",ok:false};
  if (pendingUpload?.queue.length)
    return {text:"Documents not fully saved · recover uploads",ok:false};
  if (pendingPackImport)
    return {text:"Study pack not fully saved · recover import",ok:false};
  if (!storageOK || failedWorkspaceWrites.size || hasDraftFailures())
    return {text:"Save failed · back up answers",ok:false};
  if (historyOwner?.workspace===state && historyOwner.scope===sessionKey && historyStatus==="failed")
    return {text:"Submission history unavailable",ok:false};
  if (!catalogChecked || (historyOwner?.workspace===state && historyOwner.scope===sessionKey && historyStatus==="loading"))
    return {text:"Checking local storage…",ok:false};
  return {text:navigator.onLine?"Saved on this device":"Offline · saved on this device",ok:true};
}
// Register only while this page owns data that could be lost on exit.
// Read errors alone do not imply unsaved learner edits.
let unloadGuardAttached=false;
function hasUncommittedLearnerWork() {
  return Boolean(failedWorkspaceWrites.size || failedDraftWrites.size ||
    catalogWriteConflict || savingAttempt || failedSubmissionWrites.size || pendingUpload?.queue.length || pendingPackImport);
}
function protectUnsavedExit(event) {
  // Recheck at dispatch in case the state was resolved since registration.
  if (!hasUncommittedLearnerWork()) return;
  event.preventDefault();
  event.returnValue=true;
}
function syncUnloadGuard() {
  if (typeof window==="undefined" || typeof window.addEventListener!=="function" ||
      typeof window.removeEventListener!=="function") return;
  const required=hasUncommittedLearnerWork();
  if (required===unloadGuardAttached) return;
  if (required) window.addEventListener("beforeunload",protectUnsavedExit);
  else window.removeEventListener("beforeunload",protectUnsavedExit);
  unloadGuardAttached=required;
}
function updateSaved() {
  syncUnloadGuard();
  const node=$("#saved");
  if(node) {
    const status=savedStatus();
    if(node.textContent!==status.text)node.textContent=status.text;
    node.parentElement.classList.toggle("warn",!status.ok);
  }
  if (typeof refreshWriteRecovery==="function") refreshWriteRecovery();
}

function toast(t) {
  const node=$("#toast");
  if(!node)return;
  if(!toastMessages.includes(t))toastMessages.push(t);
  node.textContent=toastMessages.join(" · ");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{
    toastMessages=[];
    node.textContent="";
  },3800);
}
function appendProblem(error) {
  const message=errorText(error);
  if(!problem)problem=message;
  else if(!problem.split("\n").includes(message))problem+="\n"+message;
}

function message(who, text, id, x) {
  if (id && state.chats.some(c => c.id === id)) return;
  state.chats.push({who,text,id:id||uid(),time:Date.now(),...(x?.sections?.length?{sections:x.sections}:{}),...(x?.actions?.length?{actions:x.actions}:{})});
  save();
}
const action = (id, label, kind = "alt", symbol = "") => '<button type="button" class="btn ' + kind +
  '" data-action="' + id + '">' + (symbol ? icon(symbol) : "") + esc(label) + '</button>';
const hero = (over, title, lead = "") => '<div class="hero"><div class="section-label">' + esc(over) +
  '</div><h1>' + esc(title) + '</h1>' + (lead ? '<p>' + esc(lead) + '</p>' : "") + '</div>';
const isOff = (p = state.plan) => Boolean(p?.offline || p?.sample);
const validMins = m => Number.isSafeInteger(m) && m >= 5 && m <= 360;
const modeTag = o => '<span class="tag" data-ai-mode="' + (o ? "offline" : "live") + '">' + (o ? "Offline ready" : "Live AI") + '</span>';
const panel = (title, inner, cls = "") => '<section class="panel ' + cls + '">' + (title ? '<h2 class="block">' +
  esc(title) + '</h2>' : "") + inner + '</section>';
const sourceText = refs => list(refs).map(esc).join(" · ");
const simpleList = xs => '<ul class="list">' + list(xs).map(x => '<li>' + esc(x) + '</li>').join("") + '</ul>';
const activeKey = () => state.current === state.plan?.lessons.length ? (state.mockIndex ? "mock-"+state.mockIndex : "mock") : "lesson-" + state.current;
const currentTest = () => state.view === "check" ? SetupTest : state.tests[activeKey()];
const answersFor = id => state.answers[id] || {};
const total = test => leaves(test).reduce((n, p) => n + p.marks, 0);
const resultList = () => Object.values(state.results);

function combo(body, side) {
  return '<div class="columns"><div class="stack">' + body + '</div><aside class="stack side">' + side +
    '</aside></div>';
}

function change(view) {
  showTab(view==="test"?"assessment":view==="results"?"results":"teach");
  state.view = view;
  problem = "";
  retry = null;
  save();
  render();
  window.scrollTo(0, 0);
  $("#main").focus({
    preventScroll: true
  });
}

function errorText(err) {
  return err instanceof Error ? err.message : String(err);
}
async function run(label, fn, {selectionGuard=null,operationGuard=null}={}) {
  if (busy) return;
  const owner=state, scope=sessionKey;
  const hash=typeof location==="undefined" ? null : location.hash;
  const stillOwned=()=>state===owner && sessionKey===scope;
  let failed=false;
  busy = label;
  problem = "";
  retry = null;
  try {
    render();
    await fn();
  } catch (e) {
    failed=true;
    if (stillOwned() && (!operationGuard || operationGuard()) &&
        (!selectionGuard || selectionGuard())) {
      appendProblem(e);
      const retryAction=()=>{
        if (retry!==retryAction || !stillOwned()) return;
        if (operationGuard && !operationGuard()) {
          retry=null;
          problem="The original request changed. Start the current operation again.";
          render();
          return;
        }
        if (selectionGuard && !selectionGuard()) {
          retry=null;
          problem="The original lesson or assessment is no longer active.";
          render();
          return;
        }
        return run(label,fn,{selectionGuard,operationGuard});
      };
      retry=retryAction;
    }
  } finally {
    busy = "";
    if (stillOwned()) save();
    // Failed selection must not trigger same-route view normalisation.
    // A hash change during the operation still needs to be processed.
    if (failed && selectionGuard && stillOwned() &&
        (typeof location==="undefined" || location.hash===hash)) render();
    else syncLocation();
  }
}

function progress(t) {
  busy = t;
  const p = $("#activity");
  if (p) p.textContent = t;
}
const responseRecord=v=>v!==null && typeof v==="object" && !Array.isArray(v);
const responseText=v=>typeof v==="string" && Boolean(v.trim());
const responseStrings=v=>Array.isArray(v) && v.every(x=>typeof x==="string");
function invalidTutorResponse(field) {
  const error=Error("The tutor returned invalid "+field+". Retry the current step.");
  error.code="AI_RESPONSE_INVALID";
  throw error;
}
function validateRoadmap(raw) {
  if (!responseRecord(raw) || !responseText(raw.subject) ||
      (raw.format!==undefined && typeof raw.format!=="string") || !Array.isArray(raw.lessons))
    invalidTutorResponse("roadmap");
  const lessons=raw.lessons.map(l=>{
    if (!responseRecord(l) || !responseText(l.title) || !responseStrings(l.topics) ||
        !responseStrings(l.refs) || (l.chapter!==undefined && typeof l.chapter!=="string") ||
        (l.difficulty!==undefined && typeof l.difficulty!=="string") ||
        (l.prerequisites!==undefined && !responseStrings(l.prerequisites)) ||
        (l.supplementary!==undefined && typeof l.supplementary!=="boolean")) invalidTutorResponse("roadmap lesson");
    return {title:l.title,topics:l.topics,refs:l.refs,chapter:l.chapter||"",difficulty:l.difficulty||"",
      ...(l.prerequisites?.length?{prerequisites:l.prerequisites}:{}),...(l.supplementary?{supplementary:true}:{})};
  });
  // AI may describe content, not set workspace flags, identities or stored results.
  return {subject:raw.subject,format:raw.format||"",lessons};
}
const sectionKindLabels=Object.freeze({
  explanation:"Beginner explanation",definition:"Exam-ready definition",application:"Practical application",
  formulas:"Rules & formulas",symbols:"Formula symbols",simple_example:"Simple example",
  worked_example:"Worked example",exam_example:"Exam-style example",visual:"Visual demonstration",
  programming:"Programming implementation",mistakes:"Common mistakes",memory:"Memory technique",summary:"Revision summary"
});
const safeMathFns={
  sqrt:[1,Math.sqrt],abs:[1,Math.abs],round:[1,Math.round],exp:[1,Math.exp],ln:[1,Math.log],
  log10:[1,Math.log10],floor:[1,Math.floor],ceil:[1,Math.ceil],pow:[2,Math.pow],min:[-2,Math.min],max:[-2,Math.max]
};
function evalSafeExpr(expr,vars){
  if(typeof expr!=="string"||!expr.trim()||expr.length>160)return null;
  const tok=expr.match(/\d+(?:\.\d+)?|[a-zA-Z][a-zA-Z0-9_]*|[+\-*/^(),]|\S/g);
  if(!tok||tok.length>80)return null;
  let i=0;const peek=()=>tok[i];
  const pE=()=>{let v=pT();while(peek()==="+"||peek()==="-"){const op=tok[i++],r=pT();v=op==="+"?v+r:v-r;}return v;};
  const pT=()=>{let v=pP();while(peek()==="*"||peek()==="/"){const op=tok[i++],r=pP();v=op==="*"?v*r:v/r;}return v;};
  const pP=()=>{let v=pU();if(peek()==="^"){i++;v=Math.pow(v,pP());}return v;};
  const pU=()=>peek()==="-"?(i++,-pU()):peek()==="+"?(i++,pU()):pA();
  const pA=()=>{
    const t=tok[i++];if(t===undefined)throw 0;
    if(t==="("){const v=pE();if(tok[i++]!==")")throw 0;return v;}
    if(/^\d/.test(t))return Number(t);
    if(/^[a-zA-Z]/.test(t)){
      if(peek()==="("&&Object.hasOwn(safeMathFns,t)){
        const [arity,fn]=safeMathFns[t];i++;const args=[pE()];
        while(peek()===","){i++;args.push(pE());}
        if(tok[i++]!==")"||(arity>0?args.length!==arity:args.length<-arity))throw 0;
        return fn(...args);
      }
      if(Object.hasOwn(vars,t))return vars[t];
    }
    throw 0;
  };
  try{const v=pE();return i===tok.length&&Number.isFinite(v)?v:null;}catch{return null;}
}
function validateTreeNode(n,st,depth){
  if(!responseRecord(n)||!responseText(n.label)||depth>6||++st.n>31||
     (n.edge!==undefined&&typeof n.edge!=="string")||(n.detail!==undefined&&typeof n.detail!=="string"))
    invalidTutorResponse("tree visual");
  const out={label:n.label};
  if(n.edge!==undefined)out.edge=n.edge;
  if(n.detail!==undefined)out.detail=n.detail;
  if(n.children!==undefined){
    if(!Array.isArray(n.children)||n.children.length>6)invalidTutorResponse("tree visual");
    out.children=n.children.map(c=>validateTreeNode(c,st,depth+1));
  }
  return out;
}
function validateVisualEdges(edges,ids,max,label){
  if(edges===undefined)return undefined;
  if(!Array.isArray(edges)||edges.length>max)invalidTutorResponse(label);
  return edges.map(e=>{
    if(!responseRecord(e)||!responseText(e.from)||!responseText(e.to)||!ids.has(e.from)||!ids.has(e.to)||
       (e.label!==undefined&&typeof e.label!=="string"))invalidTutorResponse(label);
    return {from:e.from,to:e.to,...(e.label!==undefined?{label:e.label}:{})};
  });
}
function validateTeachingVisual(v){
  if(!responseRecord(v)||!responseText(v.title)||(v.caption!==undefined&&typeof v.caption!=="string"))
    invalidTutorResponse("visual");
  const bad=()=>invalidTutorResponse(v.type+" visual");
  const base={type:v.type,title:v.title,...(v.caption!==undefined?{caption:v.caption}:{})};
  if(v.type==="chart"){
    if(!["bar","line","scatter","distribution","interval"].includes(v.kind)||!Array.isArray(v.points)||!v.points.length||v.points.length>40||
       (v.xLabel!==undefined&&typeof v.xLabel!=="string")||(v.yLabel!==undefined&&typeof v.yLabel!=="string"))bad();
    const points=v.points.map(p=>{
      if(!responseRecord(p)||!responseText(p.label)||!Number.isFinite(p.value)||
         (p.x!==undefined&&!Number.isFinite(p.x))||(p.low!==undefined&&!Number.isFinite(p.low))||
         (p.high!==undefined&&!Number.isFinite(p.high))||
         (v.kind==="interval"&&(p.low===undefined||p.high===undefined||p.low>p.high)))bad();
      return {label:p.label,value:p.value,...(p.x!==undefined?{x:p.x}:{}),...(p.low!==undefined?{low:p.low}:{}),...(p.high!==undefined?{high:p.high}:{})};
    });
    return {...base,kind:v.kind,points,...(v.xLabel!==undefined?{xLabel:v.xLabel}:{}),...(v.yLabel!==undefined?{yLabel:v.yLabel}:{})};
  }
  if(v.type==="diagram"){
    const layouts=["architecture","network","permissions","array","stack","queue","linked-list","cards"];
    if((v.layout!==undefined&&!layouts.includes(v.layout))||!Array.isArray(v.nodes)||!v.nodes.length||v.nodes.length>24)bad();
    const ids=new Set(),nodes=v.nodes.map(n=>{
      if(!responseRecord(n)||!responseText(n.id)||ids.has(n.id)||!responseText(n.label)||
         (n.detail!==undefined&&typeof n.detail!=="string")||(n.group!==undefined&&typeof n.group!=="string"))bad();
      ids.add(n.id);
      return {id:n.id,label:n.label,...(n.detail!==undefined?{detail:n.detail}:{}),...(n.group!==undefined?{group:n.group}:{})};
    });
    const edges=validateVisualEdges(v.edges,ids,40,"diagram visual");
    return {...base,...(v.layout?{layout:v.layout}:{}),nodes,...(edges?{edges}:{})};
  }
  if(v.type==="flowchart"){
    const shapes=["start","process","decision","end"];
    if(!Array.isArray(v.nodes)||!v.nodes.length||v.nodes.length>20)bad();
    const ids=new Set(),nodes=v.nodes.map(n=>{
      if(!responseRecord(n)||!responseText(n.id)||ids.has(n.id)||!responseText(n.label)||
         (n.shape!==undefined&&!shapes.includes(n.shape))||(n.detail!==undefined&&typeof n.detail!=="string"))bad();
      ids.add(n.id);
      return {id:n.id,label:n.label,...(n.shape?{shape:n.shape}:{}),...(n.detail!==undefined?{detail:n.detail}:{})};
    });
    const edges=validateVisualEdges(v.edges,ids,30,"flowchart visual");
    return {...base,nodes,...(edges?{edges}:{})};
  }
  if(v.type==="timeline"){
    if(!Array.isArray(v.events)||!v.events.length||v.events.length>24)bad();
    return {...base,events:v.events.map(e=>{
      if(!responseRecord(e)||!responseText(e.marker)||!responseText(e.title)||!responseText(e.detail))bad();
      return {marker:e.marker,title:e.title,detail:e.detail};
    })};
  }
  if(v.type==="tree")return {...base,root:validateTreeNode(v.root,{n:0},1)};
  if(v.type==="matrix"){
    if(!Array.isArray(v.rows)||!v.rows.length||v.rows.length>12||!Array.isArray(v.rows[0])||!v.rows[0].length||v.rows[0].length>12||
       v.rows.some(r=>!Array.isArray(r)||r.length!==v.rows[0].length||r.some(c=>typeof c!=="string"&&!Number.isFinite(c)))||
       (v.rowLabels!==undefined&&(!responseStrings(v.rowLabels)||v.rowLabels.length!==v.rows.length))||
       (v.colLabels!==undefined&&(!responseStrings(v.colLabels)||v.colLabels.length!==v.rows[0].length)))bad();
    return {...base,rows:v.rows.map(r=>r.slice()),...(v.rowLabels?{rowLabels:v.rowLabels.slice()}:{}),...(v.colLabels?{colLabels:v.colLabels.slice()}:{})};
  }
  if(v.type==="slider"){
    if(!Array.isArray(v.controls)||!v.controls.length||v.controls.length>5||!Array.isArray(v.outputs)||!v.outputs.length||v.outputs.length>6)bad();
    const vars={},controls=v.controls.map(c=>{
      if(!responseRecord(c)||typeof c.id!=="string"||!/^[a-zA-Z][a-zA-Z0-9_]{0,15}$/.test(c.id)||Object.hasOwn(safeMathFns,c.id)||
         Object.hasOwn(vars,c.id)||!responseText(c.label)||!Number.isFinite(c.min)||!Number.isFinite(c.max)||c.max<=c.min||
         !Number.isFinite(c.step)||c.step<=0||!Number.isFinite(c.value)||c.value<c.min||c.value>c.max||
         (c.unit!==undefined&&typeof c.unit!=="string"))bad();
      vars[c.id]=c.value;
      return {id:c.id,label:c.label,min:c.min,max:c.max,step:c.step,value:c.value,...(c.unit!==undefined?{unit:c.unit}:{})};
    });
    const outputs=v.outputs.map(o=>{
      if(!responseRecord(o)||!responseText(o.label)||!responseText(o.expr)||evalSafeExpr(o.expr,vars)===null||
         (o.unit!==undefined&&typeof o.unit!=="string")||
         (o.decimals!==undefined&&(!Number.isInteger(o.decimals)||o.decimals<0||o.decimals>6)))bad();
      return {label:o.label,expr:o.expr,...(o.unit!==undefined?{unit:o.unit}:{}),...(o.decimals!==undefined?{decimals:o.decimals}:{})};
    });
    return {...base,controls,outputs};
  }
  invalidTutorResponse("visual");
}
function validateTeachingResponse(raw) {
  const bad=x=>invalidTutorResponse("teaching "+x);
  if (!responseRecord(raw) || !Array.isArray(raw.sections) || !raw.sections.length) bad("sections");
  return {sections:raw.sections.map(s=>{
    if (!responseRecord(s) || !responseText(s.title) || !responseText(s.text)) bad("section");
    const out={title:s.title,text:s.text};
    if (s.kind!==undefined) {
      if (typeof s.kind!=="string" || !Object.hasOwn(sectionKindLabels,s.kind)) bad("kind");
      out.kind=s.kind;
    }
    if (s.definition!==undefined) {
      if (!responseRecord(s.definition) || !responseText(s.definition.term) || !responseText(s.definition.meaning)) bad("definition");
      out.definition={term:s.definition.term,meaning:s.definition.meaning};
    }
    for (const field of ["code","output","math"]) if (s[field]!==undefined) {
      if (typeof s[field]!=="string") bad(field);
      out[field]=s[field];
    }
    if (s.table!==undefined) {
      if (!Array.isArray(s.table) || !s.table.length || !Array.isArray(s.table[0]) || !s.table[0].length ||
          s.table.some(row=>!Array.isArray(row) || row.length!==s.table[0].length ||
            row.some(cell=>typeof cell!=="string" && !Number.isFinite(cell)))) bad("table");
      out.table=s.table;
    }
    if (s.explorer!==undefined) {
      const e=s.explorer;
      if (!responseRecord(e) || !responseText(e.title) || !Array.isArray(e.steps) || !e.steps.length ||
          e.steps.some(step=>!responseRecord(step) || !responseText(step.label) || !responseText(step.detail) ||
            (step.state!==undefined && typeof step.state!=="string")))
        invalidTutorResponse("interactive example");
      out.explorer={title:e.title,steps:e.steps.map(step=>({label:step.label,detail:step.detail,...(step.state!==undefined?{state:step.state}:{})}))};
    }
    if (s.expandables!==undefined) {
      if (!Array.isArray(s.expandables) || !s.expandables.length || s.expandables.length>12 ||
          s.expandables.some(x=>!responseRecord(x) || !responseText(x.title) || !responseText(x.body)))
        invalidTutorResponse("expandable explanations");
      out.expandables=s.expandables.map(x=>({title:x.title,body:x.body}));
    }
    if (s.visual!==undefined) out.visual=validateTeachingVisual(s.visual);
    return out;
  })};
}
const paperRoles=["Previous examination","Practice test","Question bank","Calculation test","Programming test","Past paper"];
const paperFiles=fs=>(fs||[]).filter(f=>paperRoles.includes(f.role));
const prepModes=Object.freeze({chapter_test:"Chapter test",quick_mcq:"Quick MCQ revision",practical:"Practical exercises",mixed_topic:"Mixed-topic assessment",difficult:"Difficult-question practice",weak_topic:"Weak-topic revision",timed_mock:"Timed mock examination"});
const chatActs=["open_lesson","next_lesson","start_assessment","open_results","open_revision","open_mock","open_roadmap","open_documents","exam_prep"];
function validateTutorResponse(task,raw) {
  if (!responseRecord(raw)) invalidTutorResponse("response");
  switch(task) {
    case "chat": {
      if (!responseText(raw.answer)) invalidTutorResponse("chat text");
      const out={answer:raw.answer};
      if (raw.sections!==undefined) {
        if (!Array.isArray(raw.sections)||raw.sections.length>6) invalidTutorResponse("chat sections");
        out.sections=validateTeachingResponse({sections:raw.sections}).sections;
      }
      if (raw.actions!==undefined) {
        if (!Array.isArray(raw.actions)||raw.actions.length>4) invalidTutorResponse("chat actions");
        out.actions=raw.actions.map(a=>{
          if (!responseRecord(a)||!chatActs.includes(a.type)||!responseText(a.label)||(a.lessonIndex!==undefined&&(!Number.isSafeInteger(a.lessonIndex)||a.lessonIndex<0))||(a.type==="open_lesson"&&a.lessonIndex===undefined)||(a.mode!==undefined&&!Object.hasOwn(prepModes,a.mode))) invalidTutorResponse("chat actions");
          return {type:a.type,label:a.label,...(a.lessonIndex!==undefined?{lessonIndex:a.lessonIndex}:{}),...(a.mode?{mode:a.mode}:{})};
        });
      }
      return out;
    }
    case "transcribe":
    case "digest": {
      if (!responseText(raw.text)) invalidTutorResponse(task+" text");
      return {text:raw.text};
    }
    case "roadmap": return validateRoadmap(raw);
    case "lesson": return validateTeachingResponse(raw);
    case "test":
    case "mock": return validateGeneratedAssessment(raw);
    case "mark": {
      if (!Array.isArray(raw.rows) || !raw.rows.length ||
          raw.rows.some(r=>!responseRecord(r) || !responseText(r.key) ||
            !Number.isFinite(r.earned) || r.earned<0 || typeof r.feedback!=="string" ||
            typeof r.model!=="string" || (r.topic!==undefined && typeof r.topic!=="string")) ||
          new Set(raw.rows.map(r=>r.key)).size!==raw.rows.length) invalidTutorResponse("marking rows");
      return {rows:raw.rows,...validateMarkInsights(raw)};
    }
    default: invalidTutorResponse("task");
  }
}
function tutorServiceError(code,message) {
  const error=Error(message);
  error.code=code;
  return error;
}
// The bridge is a data boundary. Never display or persist its free-form
// error string (which could contain source excerpts or upstream diagnostics).
const tutorFailureMessages=Object.freeze({
  AI_UNAUTHORISED:"Live AI is restricted. Sign in with an authorised account or use an offline study pack.",
  AI_CREDENTIAL_MISSING:"The project owner needs to configure the AI credential. Offline study is still available.",
  AI_CREDENTIAL_REJECTED:"The project AI credential was rejected. Contact the project owner.",
  AI_CREDITS_EXHAUSTED:"Project AI credits are exhausted. Use offline study or retry after credits are restored.",
  AI_DAILY_LIMIT:"Daily AI request limit reached. Offline study, saved lessons, and local MCQ marking remain available; your limit resets at midnight UTC.",
  AI_RATE_LIMIT:"The tutor is rate limited. Retry in a minute.",
  AI_REQUEST_INVALID:"The tutor request was invalid. Reopen the current step and retry.",
  AI_RESPONSE_INCOMPLETE:"The tutor response was incomplete. Retry with a smaller lesson scope.",
  AI_RESPONSE_INVALID:"The tutor returned invalid content. Retry the current step.",
  AI_TIMEOUT:"The tutor request timed out. Retry the current step.",
  AI_NETWORK_FAILED:"The tutor connection was interrupted. Retry the current step.",
  AI_SERVICE_UNAVAILABLE:"The tutor service is unavailable. Please retry."
});
function bridgeFailure(response) {
  const code=typeof response?.code==="string" && Object.hasOwn(tutorFailureMessages,response.code)
    ?response.code:"AI_SERVICE_UNAVAILABLE";
  let message=tutorFailureMessages[code];
  const block=response?.gatewayCooldown;
  const max=code==="AI_CREDITS_EXHAUSTED"?300000:code==="AI_RATE_LIMIT"?60000:0;
  const remaining=Number.isSafeInteger(block?.until)?block.until-Date.now():0;
  if(max && block?.code===code && remaining>0 && remaining<=max)
    message+=" Gateway cooldown: retry in "+Math.ceil(remaining/1000)+" seconds.";
  const dl=response?.dailyLimit;
  if(code==="AI_DAILY_LIMIT" && Number.isSafeInteger(dl?.used) && Number.isSafeInteger(dl?.limit))
    message="Daily AI request limit reached ("+dl.used+"/"+dl.limit+"). Offline study, saved lessons, and local MCQ marking remain available; your limit resets at midnight UTC.";
  return tutorServiceError(code,message);
}
async function ask(task, context, image) {
  const bridge = window.parent.requestFolioTutor;
  if (typeof bridge !== "function") throw tutorServiceError("AI_BRIDGE_UNAVAILABLE",
    "Open the tutor from the website homepage to use AI with your materials. The built-in course works here too.");
  const data = {
    task,
    context: JSON.stringify(context)
  };
  if (image) data.image = image;
  if (data.context.length > 185000) throw Error(
    "This lesson contains too much material for one request. Narrow the exam pointers and try again.");
  let r;
  try { r=await bridge({data}); } catch {
    if (typeof navigator!=="undefined" && !navigator.onLine) throw tutorServiceError("AI_OFFLINE","Offline. Live AI needs a connection; saved content & local MCQ marking stay available.");
    throw tutorServiceError("AI_BRIDGE_FAILED","Live AI could not be reached with this account. Use an offline study pack or sign in with an authorised account and retry.");
  }
  if (r?.ok!==true) throw bridgeFailure(r);
  let result;
  try {
    if (typeof r.content!=="string") invalidTutorResponse("response");
    result=JSON.parse(r.content);
  } catch { invalidTutorResponse("response JSON"); }
  return validateTutorResponse(task,result);
}
const navs = [
  ["materials", "Course scope", "files"],
  ["roadmap", "Roadmap", "map"],
  ["lesson", "Study", "book"],
  ["results", "Results", "chart"]
];

function canOpen(v) {
  if (v === "check") return true;
  if (v === "materials") return !state.plan?.offline;
  if (v === "results") return resultList().length > 0;
  return !!state.plan;
}

function activeNav() {
  return ["test", "lesson", "mock"].includes(state.view) ? "lesson" : state.view;
}

function renderTeaching() {
  const nav = activeNav();
  const steps = navs.filter(([id]) => id !== "results" && (id!=="materials" || !state.plan?.offline)).map(([id, label]) =>
    '<button class="teach-step" data-nav="' + id + '"' + (id === nav ? ' aria-current="step"' : '') +
    (canOpen(id) ? '' : ' disabled') + '>' + esc(label) + '</button>'
  ).join("");
  const screens = {materials: renderMaterials, roadmap: renderRoadmap, lesson: renderLesson, test: renderTest, results: renderResults};
  return '<nav class="teach-steps" aria-label="Course stages">' + steps + '</nav>' + (screens[state.view] || renderMaterials)();
}

const examTimers=new Map();
let examTimerTick=null;
const stopExamTimer=()=>{if(typeof clearInterval==="function")clearInterval(examTimerTick);examTimerTick=null;};
const fmtClock=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");};
function paintExamTimer(){
  const b=$("#exam-timer");if(!b){stopExamTimer();return;}
  const tm=examTimers.get(b.dataset.tid);if(!tm)return;
  const rem=tm.run?Math.max(0,tm.end-Date.now()):tm.rem;
  if(tm.run&&rem<=0){tm.run=false;tm.rem=0;stopExamTimer();}
  if($("#exam-timer-clock"))$("#exam-timer-clock").textContent=fmtClock(rem);
  if($("#exam-timer-status"))$("#exam-timer-status").textContent=rem<=0?"Time is up — review and submit when ready. Answers remain saved.":tm.run?"Timer running · answers saved":"Timer paused";
}
function setExamTimer(id,mins,op){
  const m=mins||examTimers.get(id)?.mins||60,cur=examTimers.get(id);
  if(op==="reset"){stopExamTimer();examTimers.set(id,{rem:m*60000,end:0,run:false,mins:m});return paintExamTimer();}
  if(op==="toggle"&&cur?.run){cur.rem=Math.max(0,cur.end-Date.now());cur.run=false;stopExamTimer();return paintExamTimer();}
  const rem=cur&&cur.rem>0?cur.rem:m*60000;
  examTimers.set(id,{rem,end:Date.now()+rem,run:true,mins:m});
  stopExamTimer();if(typeof setInterval==="function")examTimerTick=setInterval(paintExamTimer,1000);paintExamTimer();
}
function timerCard(t){
  if(!t||t.id==="setup"||(!t.timeLimitMinutes&&!activeKey().startsWith("mock")))return "";
  const m=t.timeLimitMinutes||60,tm=examTimers.get(t.id)||{rem:m*60000,run:false,mins:m},rem=tm.run?Math.max(0,tm.end-Date.now()):tm.rem;
  return '<section class="panel" id="exam-timer" data-tid="'+esc(t.id)+'" data-mins="'+m+'"><div class="folio-no">Timed mock</div><div class="tally" id="exam-timer-clock">'+fmtClock(rem)+'</div><p class="caption" id="exam-timer-status" role="status">'+(rem<=0?"Time is up — review and submit when ready. Answers remain saved.":tm.run?"Timer running · answers saved":"Timer ready · "+m+" min")+'</p><div class="actions">'+localButton("timer-toggle",tm.run?"Pause":"Start timer")+localButton("timer-reset","Reset")+'</div></section>';
}
function progressCard(test) {
  return timerCard(test)+'<section class="panel"><div class="folio-no">This assessment</div><h2>Answer progress</h2><div class="tally" id="tally"></div><p class="caption" id="remaining"></p><div class="progress" id="meter" role="progressbar" aria-label="Answered questions"><span></span></div><details class="question-navigation"><summary>Jump to a question</summary><nav id="questionlinks" aria-label="Assessment questions"></nav></details></section>';
}

function updateProgress() {
  const test = currentTest();
  if (!test || !$("#tally")) return;
  const a = answersFor(test.id);
  let filled=0,partCount=0,count=0;
  const groups=test.questions.map((q,i)=>{
    const ps=q.parts||[q];
    const completed=ps.reduce((n,p)=>n+Number(answered(a[q.parts?q.id+"."+p.id:q.id])),0);
    partCount+=ps.length;
    filled+=completed;
    const all=completed===ps.length,some=completed>0;
    if(all)count++;
    return {i,all,some};
  });
  const tally=$("#tally"),rem=$("#remaining"),m=$("#meter"),links=$("#questionlinks");
  const summary=count+" / "+groups.length;
  if(tally.dataset.progress!==summary){
    tally.innerHTML=count+'<small> / '+groups.length+' answered</small>';
    tally.dataset.progress=summary;
  }
  const remText=(groups.length-count)+" remaining · "+(partCount?Math.round(100*filled/partCount):0)+"% complete";
  if(rem&&rem.textContent!==remText)rem.textContent=remText;
  const setAttribute=(node,key,value)=>{
    const text=String(value);
    if(node.getAttribute(key)!==text)node.setAttribute(key,text);
  };
  setAttribute(m,"aria-valuenow",filled);
  setAttribute(m,"aria-valuemin",0);
  setAttribute(m,"aria-valuemax",Math.max(1,partCount));
  setAttribute(m,"aria-valuetext",filled+" of "+partCount+" answer fields completed");
  const width=(partCount?100*filled/partCount:0)+"%";
  if(m.firstElementChild.style.width!==width)m.firstElementChild.style.width=width;
  // Preserve existing controls (including focus) on ordinary text edits.
  const signature=JSON.stringify([test.id,groups.map(g=>g.all?2:g.some?1:0)]);
  if(links.dataset.progress!==signature){
    links.innerHTML=groups.map(g=>'<div class="progressline"><span class="mini-check" aria-hidden="true">'+(g.all?"✓":g.some?"–":"")+'</span><button data-action="jump" data-i="'+g.i+'">Question '+(g.i+1)+(g.all?' · answered':g.some?' · partial':' · unanswered')+'</button></div>').join("");
    links.dataset.progress=signature;
  }
}

function field(p, k, test) {
  const v = answersFor(test.id)[k],
    id = "answer-" + k;
  if (["single", "multi"].includes(p.type)) return '<fieldset class="choices" aria-labelledby="label-' + k + '">' +
    p.options.map((o, i) => '<label class="option"><input type="' + (p.type === "multi" ? "checkbox" : "radio") +
      '" name="' + id + '" data-key="' + k + '" value="' + esc(o) + '" ' + ((p.type === "multi" ? Array.isArray(
        v) && v.includes(o) : v === o) ? "checked" : "") + '><span>' + esc(o) + '</span></label>').join("") +
    '</fieldset>';
  const rows = {
    definition: 3,
    short: 4,
    theory: 6,
    calculation: 6,
    programming: 12,
    scenario: 10
  } [p.type] || 5;
  const code=p.type==="programming",tv=v==null?"":String(v);
  return '<textarea class="answer '+(code?"code":"")+'" data-key="'+k+'" id="'+id+'" aria-labelledby="label-'+k+
    '" rows="'+rows+'"'+(code?' spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off"':"")+
    ' placeholder="'+esc(p.placeholder||(code?"Write your code here…":p.type==="calculation"?
    "Show your calculation, working, or accounting entry…":"Your answer…"))+'">'+(tv.startsWith("\n")?"\n":"")+esc(tv)+'</textarea>';
}
const isTrainingAssessment=(t,p=state.plan,k=activeKey())=>t?.training===true||(p?.training===true&&!k.startsWith("mock"));
const partHint=p=>p.type==="single"?"Single-choice MCQ":p.type==="multi"?"Multiple-choice MCQ (select all that apply)":
  p.type==="calculation"?"Written calculation / working":p.type==="programming"?"Code response":"Written response";

function assessment(test) {
  const mode=test.id==="setup"?"":isTrainingAssessment(test)
    ?'<div class="testmode" data-assessment-mode="training"><span class="tag">MCQ-adapted training</span> Theory uses multiple-choice controls; practical tasks use written fields.</div>'
    :'<div class="testmode" data-assessment-mode="simulation"><span class="tag">Authentic examination simulation</span> Preserves the original examination format.</div>';
  return '<section class="panel test"><header class="testhead"><h2 class="label">' + icon("list") + (test.id ===
      "setup" ? "Interactive check" : "Assessment questions") + '</h2><span class="meta">' + test.questions.length +
    ' questions · ' + total(test) + ' marks</span></header>' + mode +
    test.questions.map((q, i) => {
      const pts = q.parts ? q.parts.reduce((n, p) => n + p.marks, 0) : q.marks;
      return '<section id="question-' + i + '" class="question"><div class="row"><span class="qnum">QUESTION ' +
        String(i + 1).padStart(2, "0") + '</span><span class="metas">' + (!q.parts && test.id !== "setup" ?
        '<span class="tag">' + partHint(q) + '</span>' : "") + '<span class="marks">' + pts + ' mark' +
        (pts === 1 ? "" : "s") + '</span></span></div><h3 id="label-' + q.id + '">' + esc(q.prompt) + '</h3>' +
        (q.parts ? q.parts.map((p, j) => {
          const k = q.id + "." + p.id;
          return '<div class="subpart"><div class="row"><span class="qnum">(' + String.fromCharCode(97 + j) +
            ')</span><span class="metas"><span class="tag">' + partHint(p) + '</span><span class="marks">' +
            p.marks + ' mark' + (p.marks === 1 ? "" : "s") + '</span></span></div><h4 id="label-' + k + '">' + esc(p
              .prompt) + '</h4>' + field(p, k, test) + '</div>';
        }).join("") : field(q, q.id, test)) +
        (test.id === "setup" ? "" : '<div class="partorigin">' + esc(q.origin || "Tutor-created practice") + (q
          .source ? " · " + esc(q.source) : "") + '</div>') + '</section>';
    }).join("") + '</section>';
}

function submission(test) {
  const pending=test.id!=="setup" && pendingFor(state,activeKey(),test.id);
  const liveW=test.id!=="setup" && !isOff() && leaves(test).some(p=>p.correct===undefined);
  return panel("",
    '<div class="submitbox"><h2 class="smalltitle">Your practice submission</h2><div class="actions">' + action(
      "backup", "Backup Answers", "alt", "copy") + action("submit", pending ? "Retry saved submission" : "Submit Answers for Marking", "primary",
      "send") + '</div><p>' + (test.id === "setup" ? "Complete both questions to start your course." :
      pending ? "A saved submission awaits marking. Retrying uses its original answers, not your current draft. Open Results and choose Retake assessment to start a new attempt." :
      liveW ? "Partial submissions ok. MCQs mark offline; written/code uses live AI or export." :
      "Partial submissions are accepted. Your answers stay on this device.") + '</p></div>');
}

function renderMaterials() {
  if (room.kind === "sample") return hero("Course setup", "Linear regression") + panel("Sample course",
    '<p>Two lessons, worked examples and a mock exam.</p><div class="actionrow">' + action("sample","Open sample course","primary","arrow") + '</div>');
  const g=state.goal||{}, rows = state.files.map(f => '<div class="fileline">' + icon("files") + '<span class="filename">' + esc(f.name) +
    '</span><select class="sel" aria-label="Role for ' + esc(f.name) + '" data-file="' + esc(f.id) + '">' +
    roles.map(r => '<option' + (f.role === r ? " selected" : "") + '>' + r + '</option>').join("") + '</select>'+memoSelect(f)+'</div>').join("");
  const flds=[["examDate","Examination date","date",""],["studyTime","Available study time","text","e.g. 2h/day"],["targetResult","Target result","text","e.g. 75%+"]]
    .map(([k,l,t,p])=>'<label class="formlabel">'+l+'<input id="goal-'+k+'" type="'+t+'" data-goal="'+k+'" value="'+esc(g[k]||"")+'"'+(p?' placeholder="'+p+'"':"")+'></label>').join("");
  return hero("Course setup","Choose your study scope")+panel("Course sources",rows+'<div class="goal-grid">'+flds+'</div>'+
    '<label class="formlabel" for="notes">Exam pointers</label><textarea class="answer" id="notes" rows="3" placeholder="Examinable scope or lecturer pointers">'+esc(state.notes)+
    '</textarea><label class="formlabel" for="goal-completedTopics">Topics already completed</label><textarea class="answer" id="goal-completedTopics" data-goal="completedTopics" rows="2" placeholder="Topics to skip">'+esc(g.completedTopics||"")+
    '</textarea>'+preferenceFields()+'<div class="actionrow">'+action("plan","Generate Study Roadmap","primary","arrow")+modeTag(false)+'</div>');
}
async function sourceBundle(request=sourceRequest(),{query=""}={}) {
  request.check();
  if (typeof query === "string" && query.trim()) {
    const extracts = await relevantExtracts(state.current, request, {query});
    request.check();
    return formatExtracts(extracts);
  }
  const entries = [];
  let skippedFailed = 0;
  const ordered = [...request.files].sort(
    (a, b) => roleRank(a.role) - roleRank(b.role)
  );
  for (const f of ordered) {
    const obj = await readableSource(f,request,{skipFailed:true});
    request.check();
    if (!obj) { skippedFailed++; continue; }
    let text = obj.digest;
    if (!text) {
      const segments = obj.units.map(u => "[" + f.name + " · " + u.ref + "]\n" + u.text);
      text = segments.join("\n\n");
      if (text.length > 32000) {
        let packets = [],
          packet = "";
        for (const s of segments)
          for (let pos = 0; pos < s.length; pos += 22000) {
            const part = s.slice(pos, pos + 22000);
            if (packet.length + part.length > 25000 && packet) {
              packets.push(packet);
              packet = "";
            }
            packet += "\n" + part;
          }
        if (packet) packets.push(packet);
        const baseline=sourceCacheBaseline(obj),notes = [];
        for (let i = 0; i < packets.length; i++) {
          request.progress("Indexing " + f.name + " · " + (i + 1) + "/" + packets.length);
          notes.push((await request.ask("digest", {
            source: f.name,
            material: packets[i]
          })).text);
        }
        text = notes.join("\n");
        await saveSourceCache({...obj,digest:text},baseline,request);
      }
    }
    entries.push({
      file: f.name,
      role: f.role,
      linkedTest: request.files.find(x=>x.id===f.memoFor)?.name,
      text
    });
  }
  if (!entries.length && skippedFailed)
    throw Error("No readable documents are available in this subject. Open Documents to retry extraction.");
  let combined = entries.map(e => e.role + (e.linkedTest?" for "+e.linkedTest:"") + " · " + e.file + "\n" + e.text).join("\n\n");
  while (combined.length > 78000) {
    const chunks = [];
    for (let i = 0; i < combined.length; i += 27000) {
      request.progress("Combining the source index…");
      chunks.push((await request.ask("digest", {
        text: combined.slice(i, i + 27000)
      })).text);
    }
    const next = chunks.join("\n");
    if (next.length >= combined.length) throw Error(
      "Your sources exceed one course index. Use narrower exam pointers or split the course.");
    combined = next;
  }
  request.check();
  return combined;
}
async function installPlan(plan, source, request=null) {
  request?.check();
  if (typeof plan.subject !== "string" || !Array.isArray(plan.lessons) || plan.lessons.some(l => !l || typeof l
      .title !== "string" || !Array.isArray(l.topics) || !Array.isArray(l.refs))) throw Error(
    "The roadmap was incomplete. Retry generation.");
  if (!plan.lessons.length) throw Error(plan.format || "No remaining lessons match these exam pointers.");
  if (source) {
    // The index has a fresh course ID. Never overwrite an existing index.
    await Materials.add({id:"index-"+plan.id,units:[],digest:source});
    request?.check();
  }
  state.nextFailure = null;
  state.plan = plan;
  state.current = 0;
  state.lessons = {};
  state.tests = {};
  state.results = {};
  state.submitted = [];
  state.opened = [];
  state.skipped = [];
  state.pending = null;
  state.pendingByTest = {};
  state.retakeFromByTest = {};
  state.selectedAttempt = null;
  state.mockIndex = 0;
  state.last = null;
  delete state.revisionGuide;
  stopExamTimer();
  // Keep all original answers in the transcript. New tests use course-specific identities.
  message("Tutor", "Your " + plan.subject + " roadmap has " + plan.lessons.length + " lessons.");
  change("roadmap");
}
async function createPlan(sample) {
  if (busy) return;
  if (!sample && !state.files.length) {
    toast("Add at least one learning source first.");
    return;
  }
  if (state.plan) {
    const msg = "Start a new course? This replaces the current roadmap and score history. Your submitted answers remain in Conversation.";
    const ok = window.Micro ? await window.Micro.holdConfirm(msg, "Replace your current course?") : window.confirm(msg);
    if (!ok) return;
  }
  const pointers=state.notes,goal=structuredClone(state.goal||{}),preferences=structuredClone(state.preferences||answersFor("setup"));
  const request=ownedSourceRequest(()=>state.notes===pointers &&
    JSON.stringify(state.goal||{})===JSON.stringify(goal) &&
    JSON.stringify(state.preferences||answersFor("setup"))===JSON.stringify(preferences));
  return run(sample ? "Opening the sample course…" : "Building your study roadmap…", async () => {
    request.check();
    if (sample) await installPlan({
      ...Sample,
      id: "sample-" + uid(),
      sample: true
    },null,request);
    else {
      const sources = await sourceBundle(request);
      const plan = await request.ask("roadmap", {sources,pointers,preferences,...goal});
      await installPlan({
        ...validateRoadmap(plan),
        id: uid(),
        scope: pointers,
        ...(Object.values(goal).some(v=>typeof v==="string"&&v.trim())?{goal}:{})
      }, sources,request);
    }
  },{operationGuard:request.owns});
}

// One selector owns the available mock examination slots. Keep legacy slot IDs.
function availableMocks(course=state.plan) {
  if(!course)return [];
  if(Array.isArray(course.mocks))return course.mocks;
  if(course.mock?.questions?.length)return [course.mock];
  if(course.sample)return [Sample.mock];
  if(course.offline)return [];
  return [{title:"Final mock examination"}];
}
function mockExamKey(index) {return index?"mock-"+index:"mock";}
function mockExamCards(workspace,progress) {
  return availableMocks(workspace.plan).map((descriptor,i)=>{
    const k=mockExamKey(i),test=workspace.tests[k],paper=test||descriptor,off=isOff(workspace.plan);
    const mode=paper.training||!off?"MCQ-adapted training":"Authentic examination simulation";
    const meta=[prepModes[paper.prepMode],paper.timeLimitMinutes?paper.timeLimitMinutes+" min":"",paper.questions?total(paper)+" marks":"Full course scope",mode].filter(Boolean).join(" · ");
    return '<div class="road"><span class="number">'+icon("list")+'</span><div><b>'+
      esc(paper.title||("Mock exam "+(i+1)))+'</b><p>'+esc(meta)+
      '</p><div class="metas">'+modeTag(off||Boolean(test))+'</div><p data-assessment-status="'+k+'">'+esc(progressLabels[progress.rows.get(k).status])+'</p></div>'+
      localButton("mock-paper","Open exam","alt",'data-index="'+i+'"')+'</div>';
  }).join("");
}
const roadEditable=(ws=state)=>Boolean(ws.plan&&!isOff(ws.plan)&&!Object.keys(ws.lessons||{}).length&&!Object.keys(ws.tests||{}).length&&!currentHistory().some(a=>belongsToCurrentAssessment(ws,a)));
function adjustRoadmap(op,i,extra){
 if(busy||catalogRestoreError||workspaceRecoveryActive()||!state.plan)return false;
 const ls=state.plan.lessons,ed=!isOff(),open=typeof document!=="undefined"&&Boolean($("#roadmap-adjust")?.open);
 const done=()=>{save();render();if(open&&$("#roadmap-adjust"))$("#roadmap-adjust").open=true;return true;};
 if(op==="add"){
  const t=String(i||"").trim();if(!ed||!t)return false;
  const ts=String(extra?.topics||"").split(",").map(s=>s.trim()).filter(Boolean);
  ls.push({title:t,chapter:"",difficulty:"Intermediate",topics:ts.length?ts:[t],refs:[],...(extra?.supp?{supplementary:true}:{})});
  return done();
 }
 if(!Number.isInteger(i)||i<0||i>=ls.length)return false;
 if(op==="skip"){const k="lesson-"+i,sk=[...(state.skipped||[])],at=sk.indexOf(k);at>=0?sk.splice(at,1):sk.push(k);state.skipped=sk;return done();}
 if(!ed)return false;
 if(op==="supp"){ls[i].supplementary?delete ls[i].supplementary:ls[i].supplementary=true;return done();}
 if(!roadEditable())return false;
 const sk=new Set((state.skipped||[]).map(k=>ls[+k.slice(7)]).filter(Boolean)),d=op==="up"?-1:op==="down"?1:0;
 if(d){if(i+d<0||i+d>=ls.length)return false;[ls[i],ls[i+d]]=[ls[i+d],ls[i]];}
 else if(op==="del"&&ls.length>1)ls.splice(i,1);else return false;
 state.skipped=ls.map((l,n)=>sk.has(l)?"lesson-"+n:0).filter(Boolean);
 if(state.current>=ls.length)state.current=ls.length-1;
 return done();
}
function renderRoadmap(){
 const plan=state.plan;if(!plan)return renderMaterials();
 const p=courseProgress(),rec=recommendedLesson(state,currentHistory()),ed=!isOff(plan),st=roadEditable(),g=plan.goal||{};
 const tg=(t,x="")=>'<span class="tag"'+x+'>'+esc(t)+'</span>',rb=(op,i,l)=>'<button class="btn alt" data-action="road" data-op="'+op+'" data-i="'+i+'">'+l+'</button>';
 const gTxt=[plan.format,g.examDate&&"Exam: "+g.examDate,g.studyTime&&"Time: "+g.studyTime,g.targetResult&&"Target: "+g.targetResult].filter(Boolean).join(" · ");
 const recBar=rec>=0&&rec<plan.lessons.length?'<div class="actions rec-bar">'+tg("Recommended next")+'<b>Lesson '+(rec+1)+' · '+esc(plan.lessons[rec].title)+'</b>'+action("openrecommended",p.rows.get("lesson-"+rec).stage==="notStarted"?"Start lesson":"Continue lesson","primary","arrow")+'</div>':rec===plan.lessons.length?'<div class="actions rec-bar">'+tg("Recommended next")+localButton("tab","Open mock exams","primary",'data-id="mock-exams"')+'</div>':"";
 let ch="";
 const rows=plan.lessons.map((l,i)=>{
  const k="lesson-"+i,r=p.rows.get(k),h=l.chapter&&l.chapter!==ch?'<h3 class="chapter-title">'+esc(l.chapter)+'</h3>':"";ch=l.chapter;
  return h+'<div class="road"><span class="number">'+String(i+1).padStart(2,"0")+'</span><div><b>'+esc(l.title)+'</b><p>'+esc(l.difficulty)+(list(l.refs).length?' · '+sourceText(l.refs):"")+'</p>'+(list(l.prerequisites).length?'<p>Prerequisites: '+esc(list(l.prerequisites).join(", "))+'</p>':"")+'<div class="metas">'+tg(lessonStateLabels[r.stage],' data-lesson-state="'+k+'" data-stage="'+r.stage+'"')+modeTag(!ed||Boolean(state.lessons[k]))+(r.skipped?tg("Skipped"):"")+(l.supplementary?tg("Supplementary"):"")+(rec===i?tg("Recommended"):"")+'</div><p data-assessment-status="'+k+'">'+esc(progressLabels[r.status])+'</p></div><div class="actions"><button class="btn alt" data-action="openlesson" data-i="'+i+'">'+(r.submitted?"Review":r.stage==="studying"||r.stage==="assessmentInProgress"?"Continue":"Study")+'</button>'+rb("skip",i,r.skipped?"Include":"Skip")+'</div></div>';
 }).join("");
 const adj=ed?'<details class="panel" id="roadmap-adjust"><summary>Review and adjust roadmap</summary><p class="caption">'+(st?"Reorder, mark supplementary, remove, or add lessons before study begins.":"Order locks after study begins to protect saved answers.")+'</p>'+plan.lessons.map((l,i)=>'<div class="fileline"><span class="filename">'+String(i+1).padStart(2,"0")+' · '+esc(l.title)+'</span><div class="actions">'+(st&&i?rb("up",i,"Up"):"")+(st&&i<plan.lessons.length-1?rb("down",i,"Down"):"")+rb("supp",i,l.supplementary?"Core":"Supplementary")+(st&&plan.lessons.length>1?rb("del",i,"Remove"):"")+'</div></div>').join("")+'<form id="add-lesson-form" class="compact-form"><label class="formlabel">Add lesson<input id="new-lesson-title" maxlength="140" required placeholder="Lesson title"></label><label class="formlabel">Topics<input id="new-lesson-topics" maxlength="240" placeholder="Comma-separated subtopics"></label><label class="option"><input type="checkbox" id="new-lesson-supp">Supplementary</label><button class="btn alt">Add to roadmap</button></form></details>':"";
 const mocks=mockExamCards(state,p),sources=plan.sources||state.files.map(f=>[f.name,f.role]);
 return hero("Study roadmap",plan.subject,gTxt)+panel("Lesson assessment progress",progressSummary(p.lessons,"Lesson")+recBar+rows)+adj+panel("Mock exam progress",progressSummary(p.mocks,"Mock exam")+mocks)+(sources.length?panel("Study sources",'<div class="prose">'+table([["Document","Purpose"],...sources])+'</div>'):"");
}
function markingSources(files,test) {
  const ids=new Set(test.questions.map(q=>q.paperId||""));
  const paper=ids.size===1 && !ids.has("") ? files.find(f=>f.id===[...ids][0]) : null;
  return files.filter(f=>f.role!=="Marking memorandum" ? !f.memoFor :
    paper && f.memoFor===paper.id && memoTarget(f,paper));
}
async function contextFor(index=state.current,markingTest=null) {
  const request=sourceRequest();
  const preferences=state.preferences, revision=resultList().flatMap(r=>r.priorities||[]).slice(-10);
  const p = state.plan;
  if (markingTest) {
    const scoped={...request,files:markingSources(request.files,markingTest)};
    const extracts=await relevantExtracts(index,scoped);
    request.check();
    return {subject:p.subject,scope:p.scope,format:p.format,
      sources:formatExtracts(extracts),
      originalExtracts:extracts};
  }
  const extracts=await relevantExtracts(index,request);
  request.check();
  let sources=formatExtracts(extracts);
  if (!sources) {
    const sourceIndex = await Materials.get("index-" + p.id);
    request.check();
    if (!sourceIndex?.digest) throw Error("The source index is missing. Re-add the materials and rebuild the roadmap.");
    sources = sourceIndex.digest;
  }
  return {
    subject: p.subject,
    scope: p.scope,
    format: p.format,
    roadmap: p.lessons,
    sources,
    originalExtracts: extracts, preferences, revision
  };
}

const outputPredictRe=/\b(?:predict\s+(?:the\s+)?output|what\s+(?:is|will\s+be)\s+the\s+output|what\s+does\s+(?:this|the\s+following)\s+(?:code|program|snippet)\s+(?:output|print|return))\b/i;
const theoryLeadRe=/^\s*(?:define|state\s+the\s+definition|explain|describe|compare|contrast|distinguish|differentiate|discuss|summari[sz]e|outline|list\s+the\s+assumptions|state\s+(?:the\s+)?assumptions?|interpret\s+the\s+(?:result|p-value|confidence|output)|identify\s+(?:the\s+)?(?:formula|syntax|error|bug|assumption|concept|correct)|what\s+is\s+(?:a|an|the)\s+(?:definition|difference|purpose|meaning|syntax|error|assumption)|which\s+(?:formula|syntax|statement|option|error))\b/i;
const practicalTaskRe=/\b(?:calculate|compute|solve|derive|evaluate|find\s+the\s+(?:value|mean|variance|sum|total|balance|probability|residual|slope|intercept)|journal|ledger|balance\s+sheet|trial\s+balance|write|implement|complete|fix|correct\s+(?:the\s+)?(?:code|program|function)|debug|refactor|construct|create|store|print)\b/i;
const disguisedTheory=(type,prompt)=>(type==="calculation"||type==="programming")&&typeof prompt==="string"&&
  (outputPredictRe.test(prompt)||(theoryLeadRe.test(prompt)&&!practicalTaskRe.test(prompt)));
// Training-only policy. Legacy packs and authentic simulations keep their original format.
function validateTrainingPart(p) {
  const fail=msg=>{const e=Error(msg);e.code="AI_RESPONSE_INVALID";throw e;};
  if (!["single","multi","calculation","programming"].includes(p?.type)) fail("Theory must use MCQ controls. Retry assessment generation.");
  if (disguisedTheory(p.type,p.prompt)) fail("Theory must use MCQ controls; do not disguise theory as a practical question.");
  if (["single","multi"].includes(p.type)) {
    const options=p.options;
    if (!Array.isArray(options) || options.length<4 || options.some(v=>typeof v!=="string" || !v.trim()) ||
        new Set(options.map(v=>v.trim().toLowerCase())).size!==options.length) fail("Training MCQs need at least four distinct options.");
    const key=p.correct;
    if (p.type==="single" ? typeof key!=="string" || !options.includes(key) :
        !Array.isArray(key) || !key.length || key.length>=options.length || new Set(key).size!==key.length || key.some(v=>!options.includes(v))) fail("Training MCQ answer key is invalid.");
    if (typeof p.model!=="string" || !p.model.trim()) fail("Training MCQs need a post-submission explanation.");
  }
  return p;
}
function validateGeneratedAssessment(raw) {
  const bad=invalidTutorResponse;
  if (!responseRecord(raw) || !Array.isArray(raw.questions) || !raw.questions.length ||
      (raw.title!==undefined && !responseText(raw.title)) ||
      (raw.timeLimitMinutes!==undefined && !validMins(raw.timeLimitMinutes)) ||
      (raw.totalMarks!==undefined && (!Number.isSafeInteger(raw.totalMarks) || raw.totalMarks<1))) bad("assessment");
  let allocation=0,singleCount=0;
  const singlePos=new Set();
  function metadata(q) {
    if (!responseRecord(q) || !responseText(q.prompt)) bad("question prompt");
    const clean={prompt:q.prompt};
    for(const field of ["topic","source","model","rubric"]) if(q[field]!==undefined) {
      if(typeof q[field]!=="string") bad("question "+field);
      clean[field]=q[field];
    }
    return clean;
  }
  function part(p) {
    const clean=metadata(p);
    if (p.parts!==undefined || !Number.isSafeInteger(p.marks) || p.marks<1) bad("question marks or nesting");
    validateTrainingPart(p);
    allocation+=p.marks;
    if (!Number.isSafeInteger(allocation)) bad("assessment allocation");
    clean.type=p.type;clean.marks=p.marks;
    if (p.type==="single" || p.type==="multi") {
      clean.options=p.options.slice();
      clean.correct=Array.isArray(p.correct)?p.correct.slice():p.correct;
      if (p.distractors!==undefined) {
        if (!responseRecord(p.distractors)) bad("MCQ distractors");
        const d={};
        for (const [k,v] of Object.entries(p.distractors)) {
          if (!clean.options.includes(k) || !responseText(v)) bad("MCQ distractors");
          d[k]=v;
        }
        if (Object.keys(d).length) clean.distractors=d;
      }
      if (p.type==="single") {singleCount++;singlePos.add(clean.options.indexOf(clean.correct));}
    } else {
      if(p.options!==undefined || p.distractors!==undefined) bad("practical question options");
      if(p.correct!==undefined) {
        if(p.type!=="calculation" || !Number.isFinite(p.correct)) bad("practical answer key");
        clean.correct=p.correct;
      }
    }
    return clean;
  }
  const questions=raw.questions.map((q,i)=>{
    const clean=metadata(q);
    const origin=q.origin==="Original exam question" && responseText(q.source)?"Original exam question":"Tutor-created practice";
    const paper=origin==="Original exam question" && responseText(q.paperId)?{paperId:q.paperId}:{};
    if(q.parts!==undefined) {
      if(!Array.isArray(q.parts) || !q.parts.length) bad("subquestions");
      const parts=q.parts.map((p,j)=>({...part(p),id:"p"+(j+1)}));
      if(q.marks!==undefined && q.marks!==parts.reduce((n,p)=>n+p.marks,0)) bad("question marks");
      return {...clean,id:"q"+(i+1),origin,...paper,parts};
    }
    return {...part(q),id:"q"+(i+1),origin,...paper};
  });
  if ((raw.totalMarks!==undefined && raw.totalMarks!==allocation) || (singleCount>=3 && singlePos.size<=1))
    bad(singleCount>=3 && singlePos.size<=1 ? "MCQ answer positions" : "assessment total marks");
  return {title:raw.title,...(raw.timeLimitMinutes!==undefined?{timeLimitMinutes:raw.timeLimitMinutes}:{}),questions};
}
function normalizeTest(raw,id,title) {
  const valid=validateGeneratedAssessment(raw),papers=paperFiles(state.files);
  valid.questions.forEach((q,i)=>{
    const original=raw.questions[i];
    if(q.origin==="Original exam question" && papers.some(f=>f.id===original.paperId)) q.paperId=original.paperId;
    else delete q.paperId;
  });
  return {id,title,subject:state.plan.subject,training:true,questions:valid.questions};
}
async function askAssessment(task,payload,check,extra) {
  let retryReason="";
  for (let i=0;i<2;i++) {
    try {
      const raw=await ask(task,{...payload,...(retryReason?{retryReason}:{})});
      check();
      const valid=validateGeneratedAssessment(raw);
      if (extra) extra(valid);
      return {raw,valid};
    } catch (err) {
      check();
      if (err?.code==="AI_RESPONSE_INVALID"&&i===0) {retryReason=errorText(err);progress("Regenerating invalid assessment questions…");continue;}
      throw err;
    }
  }
}
// Preparation requests are owned by an exact workspace visit and course object.
// The course identity alone is insufficient while hash navigation is deferred
// or a background lesson prefetch remains in flight.
function studyInputSignature() {
  return JSON.stringify([
    typeof location==="undefined"?null:location.hash,
    state.current,state.mockIndex,state.view,state.notes,state.preferences,
    state.files.map(f=>[f.id,f.name,f.role,f.memoFor,f.folder])
  ]);
}
function studyRequest(index,mockIndex=state.mockIndex||0) {
  const workspace=state, scope=sessionKey, course=state.plan;
  if (!course || !Number.isInteger(index) || index<0 || index>course.lessons.length)
    throw Error("Choose a valid lesson or mock examination.");
  const mock=index===course.lessons.length;
  if (mock && (!Number.isInteger(mockIndex) || mockIndex<0 ||
      mockIndex>=availableMocks(course).length)) throw Error("Choose a valid mock examination.");
  const k=mock ? mockExamKey(mockIndex) : "lesson-"+index;
  return {workspace,scope,course,index,mockIndex,mock,k,input:studyInputSignature()};
}
function ownsStudyRequest(r) {
  return state===r.workspace && sessionKey===r.scope && state.plan===r.course &&
    studyInputSignature()===r.input;
}
function requireStudyOwner(r) {
  if (!ownsStudyRequest(r)) throw Error("The original course or lesson selection is no longer active.");
}
function selectionGuardFor(r) {
  const current=state.current, mockIndex=state.mockIndex, view=state.view;
  const hash=typeof location==="undefined" ? null : location.hash;
  return ()=>ownsStudyRequest(r) && state.current===current &&
    state.mockIndex===mockIndex && state.view===view &&
    (typeof location==="undefined" || location.hash===hash);
}
function requireSelection(guard) {
  if (!guard()) throw Error("The original lesson or assessment request was superseded.");
}
function commitStudySelection(r) {
  state.current=r.index;
  if (r.mock) state.mockIndex=r.mockIndex;
}
const studyLoads=new WeakMap();
function scopedStudyLoad(r,key,work) {
  let bucket=studyLoads.get(r.workspace);
  if (!bucket || bucket.course!==r.course || bucket.scope!==r.scope) {
    bucket={course:r.course,scope:r.scope,requests:new Map()};
    studyLoads.set(r.workspace,bucket);
  }
  // Share only requests with identical original inputs. An older route's
  // completion must neither block nor remove a newer request's entry.
  const ownedKey=JSON.stringify([key,r.input]);
  if (bucket.requests.has(ownedKey)) return bucket.requests.get(ownedKey);
  const pending=Promise.resolve().then(work).finally(()=>bucket.requests.delete(ownedKey));
  bucket.requests.set(ownedKey,pending);
  return pending;
}
async function ensureLesson(i,request=studyRequest(i)) {
  const r=request;
  requireStudyOwner(r);
  if (r.mock || i!==r.index) throw Error("Choose a valid lesson.");
  const k=r.k, info=r.course.lessons[i];
  if (r.workspace.lessons[k]) return;
  return scopedStudyLoad(r,"lesson/"+k,async()=>{
    requireStudyOwner(r);
    if (r.workspace.lessons[k]) return;
    let payload=info;
    if (!r.course.offline && !r.course.sample) {
      const context=await contextFor(i);
      requireStudyOwner(r);
      payload=validateTeachingResponse(await ask("lesson",{...context,lesson:info}));
    }
    requireStudyOwner(r);
    if (!Array.isArray(payload?.sections)||!payload.sections.length||payload.sections.some(s=>typeof s?.title!=="string"||typeof s.text!=="string"))
      throw Error("The teaching material was incomplete. Retry this lesson.");
    if (!r.workspace.lessons[k]) {
      r.workspace.lessons[k]={...info,sections:payload.sections};
      save();
    }
  });
}
async function ensureTest(r=studyRequest(state.current)) {
  requireStudyOwner(r);
  if (r.workspace.tests[r.k]) return;
  return scopedStudyLoad(r,"test/"+r.k,async()=>{
    requireStudyOwner(r);
    if (r.workspace.tests[r.k]) return;
    const {course,k,mock,index,mockIndex}=r, info=course.lessons[index];
    const local=course.offline||course.sample;
    let test;
    if (local) {
      const raw=mock ? availableMocks(course)[mockIndex] : info;
      requireStudyOwner(r);
      if (!raw || !Array.isArray(raw.questions) || !raw.questions.length)
        throw Error("No saved assessment for this lesson in this offline study pack.");
      const title=mock?(raw.title||"Final mock examination"):"Lesson "+(index+1)+" · "+info.title;
      test={id:course.id+"/"+k,subject:course.subject,title,questions:structuredClone(raw.questions)};
      for(const x of ["timeLimitMinutes","prepMode","training"])if(raw[x])test[x]=raw[x];
    } else {
      const context=await contextFor(index);
      requireStudyOwner(r);
      const papers=paperFiles(r.workspace.files).map(f=>({id:f.id,name:f.name}));
      const examDate=r.workspace.goal?.examDate||course.goal?.examDate||"",desc=mock?availableMocks(course)[mockIndex]:null;
      const {raw}=await askAssessment(mock?"mock":"test",{...context,papers,lesson:mock?"Full course":r.workspace.lessons[k],...(examDate?{examDate}:{}),...(desc?.prepMode?{prepMode:desc.prepMode}:{})},()=>requireStudyOwner(r));
      const title=mock?(raw.title||"Final mock examination"):"Lesson "+(index+1)+" · "+info.title;
      test=normalizeTest(raw,course.id+"/"+k,title);
    }
    if (!r.workspace.tests[k]) {r.workspace.tests[k]=test;save();}
  });
}

function openLesson(i) {
  if (busy || !state.plan || !Number.isInteger(i) || i<0 || i>state.plan.lessons.length) return;
  if(i===state.plan.lessons.length && !availableMocks().length)
    return navigate(room.kind,room.id,"mock-exams");
  const request=studyRequest(i), guard=selectionGuardFor(request);
  if (request.mock && state.results[request.k]) {
    commitStudySelection(request);
    state.last=request.k;
    change("results");
    return;
  }
  if (request.mock) return startAssessment(i,request.mockIndex);
  return run("Preparing your lesson…",async()=>{
    requireSelection(guard);
    await ensureLesson(i,request);
    requireSelection(guard);
    commitStudySelection(request);
    if (!Array.isArray(state.opened)) state.opened=[];
    if (!state.opened.includes(request.k)) state.opened.push(request.k);
    change("lesson");
  },{selectionGuard:guard});
}

function table(rows) {
  if (!Array.isArray(rows) || !rows.length) return "";
  return '<div class="scrollbox" tabindex="0" role="region" aria-label="Study table, scroll horizontally if needed"><table>' + rows.filter(Array.isArray).map((row, i) => '<tr>' + row.map(x => i ?
    '<td>' + esc(x) + '</td>' : '<th scope="col">' + esc(x) + '</th>').join("") + '</tr>').join("") + '</table></div>';
}

function simulation() {
  return '<div class="sim"><svg class="plot" viewBox="0 0 300 125" role="img" aria-label="Predicted value over distance"><path d="M18 10V110H280 M18 60H280 M148 12V110" stroke="#8493AA" stroke-width="1" fill="none"/><line id="simline" stroke="#1371BE" stroke-width="3"/><circle id="simpoint" fill="#161B33" r="4"/></svg><div class="sliders">' +
    [
      ["slope", "Slope", 0, 5, 3],
      ["base", "Intercept", 0, 10, 5],
      ["x", "Distance", 0, 10, 4]
    ].map(([id, s, min, max, v]) => '<label>' + s + '<input id="sim-' + id + '" type="range" min="' + min +
      '" max="' + max + '" value="' + v + '"></label>').join("") + '</div><output id="simout"></output></div>';
}

function updateSim() {
  if (!$("#simline")) return;
  const m = +$("#sim-slope").value,
    b = +$("#sim-base").value,
    x = +$("#sim-x").value,
    py = y => 110 - 1.55 * y;
  const line = $("#simline");
  for (const [k, v] of Object.entries({
      x1: 18,
      y1: py(b),
      x2: 278,
      y2: py(10 * m + b)
    })) line.setAttribute(k, v);
  $("#simpoint").setAttribute("cx", 18 + 26 * x);
  $("#simpoint").setAttribute("cy", py(m * x + b));
  $("#simout").textContent = "ŷ = " + m + " × " + x + " + " + b + " = " + (m * x + b) + " rand";
}

function renderChartVisual(v){
  const W=360,H=176,L=42,R=16,T=16,B=34,pw=W-L-R,ph=H-T-B,pts=v.points;
  const trim=s=>s.length>12?s.slice(0,11)+"…":s;
  const fmt=n=>Number.isInteger(n)?String(n):String(Number(n.toFixed(2)));
  const tx=(x,y,t,a="",c="#5B6478",sz=9)=>'<text x="'+x+'" y="'+y+'" font-size="'+sz+'"'+(a?' text-anchor="'+a+'"':"")+' fill="'+c+'">'+esc(t)+'</text>';
  let body="";
  if(v.kind==="interval"){
    const vals=pts.flatMap(p=>[p.low,p.value,p.high]);
    const lo=Math.min(...vals),hi=Math.max(...vals),sp=hi-lo||1;
    const sx=x=>L+((x-lo)/sp)*pw,rowH=ph/pts.length;
    body='<line x1="'+L+'" y1="'+(H-B)+'" x2="'+(W-R)+'" y2="'+(H-B)+'" stroke="#8493AA"/>'+
      tx(L,H-18,fmt(lo))+tx(W-R,H-18,fmt(hi),"end")+
      pts.map((p,i)=>{
        const y=T+(i+0.5)*rowH,x1=sx(p.low).toFixed(1),x2=sx(p.high).toFixed(1),xm=sx(p.value).toFixed(1),yf=y.toFixed(1);
        return tx(L-4,y+3,trim(p.label),"end","#161B33")+
          '<line x1="'+x1+'" y1="'+yf+'" x2="'+x2+'" y2="'+yf+'" stroke="#1371BE" stroke-width="3"/>'+
          '<line x1="'+x1+'" y1="'+(y-5).toFixed(1)+'" x2="'+x1+'" y2="'+(y+5).toFixed(1)+'" stroke="#1F3864" stroke-width="1.5"/>'+
          '<line x1="'+x2+'" y1="'+(y-5).toFixed(1)+'" x2="'+x2+'" y2="'+(y+5).toFixed(1)+'" stroke="#1F3864" stroke-width="1.5"/>'+
          '<circle cx="'+xm+'" cy="'+yf+'" r="4" fill="#1B7F4B"/>';
      }).join("");
  }else{
    const ys=pts.map(p=>p.value),yMin=v.kind==="bar"?Math.min(0,...ys):Math.min(...ys),yMax=Math.max(...ys),ySp=yMax-yMin||1;
    const sy=y=>T+ph-((y-yMin)/ySp)*ph;
    body='<path d="M'+L+' '+T+'V'+(H-B)+'H'+(W-R)+'" stroke="#8493AA" fill="none"/>'+
      tx(L-4,T+6,fmt(yMax),"end")+tx(L-4,H-B,fmt(yMin),"end");
    if(v.kind==="bar"){
      const bw=Math.min(34,pw/pts.length*0.65),step=pw/pts.length,baseY=sy(Math.max(yMin,0));
      body+=pts.map((p,i)=>{
        const x=L+i*step+(step-bw)/2,y=sy(p.value),h=Math.max(2,Math.abs(baseY-y)),top=Math.min(y,baseY),cx=(x+bw/2).toFixed(1);
        return '<rect x="'+x.toFixed(1)+'" y="'+top.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="2" fill="#1371BE"/>'+
          tx(cx,(top-3).toFixed(1),fmt(p.value),"middle","#161B33",8.5)+
          tx(cx,H-B+12,trim(p.label),"middle","#5B6478",8.5);
      }).join("");
    }else{
      const xs=pts.map((p,i)=>p.x??i),xMin=Math.min(...xs),xMax=Math.max(...xs),xSp=xMax-xMin||1;
      const sx=x=>L+(pts.length===1?pw/2:((x-xMin)/xSp)*pw);
      const coords=pts.map((p,i)=>[sx(xs[i]),sy(p.value)]);
      if(v.kind==="distribution"&&coords.length>1)
        body+='<polygon points="'+coords[0][0].toFixed(1)+','+(H-B)+' '+coords.map(c=>c[0].toFixed(1)+','+c[1].toFixed(1)).join(" ")+' '+coords.at(-1)[0].toFixed(1)+','+(H-B)+'" fill="#EAF2FB"/>';
      if(v.kind!=="scatter"&&coords.length>1)
        body+='<polyline points="'+coords.map(c=>c[0].toFixed(1)+','+c[1].toFixed(1)).join(" ")+'" fill="none" stroke="#1371BE" stroke-width="2.2"/>';
      body+=coords.map((c,i)=>'<circle cx="'+c[0].toFixed(1)+'" cy="'+c[1].toFixed(1)+'" r="3.5" fill="'+(v.kind==="scatter"?"#1F3864":"#1B7F4B")+'"/>'+
        (pts.length<=8?tx(c[0].toFixed(1),H-B+12,trim(pts[i].label),"middle","#5B6478",8.5):"")).join("");
    }
  }
  const axis=(v.xLabel?tx(L+pw/2,H-4,v.xLabel,"middle","#1F3864"):"")+
    (v.yLabel?'<text x="11" y="'+(T+ph/2)+'" font-size="9" text-anchor="middle" fill="#1F3864" transform="rotate(-90 11 '+(T+ph/2)+')">'+esc(v.yLabel)+'</text>':"");
  return '<svg class="edu-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(v.title)+'">'+body+axis+'</svg>';
}
function renderDiagramVisual(v){
  const lay=v.layout||"architecture",byId=new Map(v.nodes.map(n=>[n.id,n]));
  const cell=(n,badge="")=>'<div class="edu-node">'+(badge?'<span class="edu-badge">'+esc(badge)+'</span>':"")+'<b>'+esc(n.label)+'</b>'+(n.detail?'<small>'+esc(n.detail)+'</small>':"")+'</div>';
  let body="";
  if(lay==="array")body='<div class="edu-seq edu-array">'+v.nodes.map((n,i)=>cell(n,"["+i+"]")).join("")+'</div>';
  else if(lay==="stack")body='<div class="edu-stack">'+v.nodes.map((n,i)=>cell(n,i===0?"TOP":"")).join("")+'</div>';
  else if(lay==="queue")body='<div class="edu-seq edu-queue">'+v.nodes.map((n,i)=>cell(n,i===0?"FRONT":i===v.nodes.length-1?"REAR":"")).join("")+'</div>';
  else if(lay==="linked-list")body='<div class="edu-seq edu-list">'+v.nodes.map(n=>cell(n)+'<span class="edu-arrow" aria-hidden="true">→</span>').join("")+'<span class="edu-null">null</span></div>';
  else{
    const groups=new Map();
    for(const n of v.nodes){const g=n.group||"";if(!groups.has(g))groups.set(g,[]);groups.get(g).push(n);}
    body='<div class="edu-arch">'+[...groups].map(([g,ns])=>'<div class="edu-group">'+(g?'<div class="edu-gtitle">'+esc(g)+'</div>':"")+'<div class="edu-nodes">'+ns.map(n=>cell(n)).join("")+'</div></div>').join("")+'</div>';
  }
  const links=v.edges?.length?'<ul class="edu-edges">'+v.edges.map(e=>'<li><b>'+esc(byId.get(e.from)?.label||e.from)+'</b><span class="edu-arrow">→</span><b>'+esc(byId.get(e.to)?.label||e.to)+'</b>'+(e.label?' <span>('+esc(e.label)+')</span>':"")+'</li>').join("")+'</ul>':"";
  return body+links;
}
function renderFlowchartVisual(v){
  const byId=new Map(v.nodes.map(n=>[n.id,n])),out=new Map();
  for(const e of v.edges||[]){if(!out.has(e.from))out.set(e.from,[]);out.get(e.from).push(e);}
  return '<ol class="edu-flow">'+v.nodes.map(n=>{
    const es=out.get(n.id)||[];
    return '<li class="edu-flow-node edu-shape-'+esc(n.shape||"process")+'"><b>'+esc(n.label)+'</b>'+(n.detail?'<small>'+esc(n.detail)+'</small>':"")+
      (es.length?'<div class="edu-flow-links">'+es.map(e=>'<span class="tag">'+(e.label?esc(e.label)+' → ':'↓ ')+esc(byId.get(e.to)?.label||e.to)+'</span>').join("")+'</div>':"")+'</li>';
  }).join("")+'</ol>';
}
function renderTimelineVisual(v){
  return '<ol class="edu-timeline">'+v.events.map(e=>'<li><span class="tag">'+esc(e.marker)+'</span><div><b>'+esc(e.title)+'</b><p>'+esc(e.detail)+'</p></div></li>').join("")+'</ol>';
}
function renderTreeBranch(n){
  return '<li><div class="edu-tree-node">'+(n.edge?'<span class="edu-edge-tag">'+esc(n.edge)+'</span>':"")+'<b>'+esc(n.label)+'</b>'+(n.detail?'<small>'+esc(n.detail)+'</small>':"")+'</div>'+
    (n.children?.length?'<ul>'+n.children.map(renderTreeBranch).join("")+'</ul>':"")+'</li>';
}
function renderMatrixVisual(v){
  const head=v.colLabels?'<tr>'+(v.rowLabels?'<th></th>':"")+v.colLabels.map(c=>'<th scope="col">'+esc(c)+'</th>').join("")+'</tr>':"";
  const rows=v.rows.map((r,i)=>'<tr>'+(v.rowLabels?'<th scope="row">'+esc(v.rowLabels[i])+'</th>':"")+r.map(c=>'<td>'+esc(c)+'</td>').join("")+'</tr>').join("");
  return '<div class="scrollbox" tabindex="0" role="region" aria-label="'+esc(v.title)+'"><table class="edu-matrix">'+head+rows+'</table></div>';
}
function sectionByKey(key){
  const m=String(key).match(/^(rev-|c(\d+)-)?(\d+)$/);
  if(!m)return null;
  const secs=m[1]==="rev-"?state.revisionGuide?.sections:m[2]!==undefined?state.chats[+m[2]]?.sections:state.lessons[activeKey()]?.sections;
  return secs?.[+m[3]]||null;
}
function renderSliderVisual(v,idx){
  return '<div class="sim edu-slider" data-slider-sec="'+idx+'"><div class="sliders">'+v.controls.map(c=>
    '<label><span>'+esc(c.label)+': <strong data-slider-val="'+esc(c.id)+'">'+esc(c.value)+(c.unit?" "+esc(c.unit):"")+'</strong></span>'+
    '<input type="range" data-slider="'+idx+'" data-var="'+esc(c.id)+'" min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" value="'+c.value+'"></label>'
  ).join("")+'</div><div class="edu-outputs" data-slider-out="'+idx+'"></div></div>';
}
function updateSliders(onlyIdx=null){
  document.querySelectorAll("[data-slider-sec]").forEach(box=>{
    const idx=box.dataset.sliderSec;
    if(onlyIdx!==null&&String(idx)!==String(onlyIdx))return;
    const v=sectionByKey(idx)?.visual;
    if(!v||v.type!=="slider")return;
    const vars={};
    box.querySelectorAll("input[data-slider]").forEach(inp=>{
      const id=inp.dataset.var,val=Number(inp.value);
      vars[id]=val;
      const c=v.controls.find(x=>x.id===id);
      const lbl=box.querySelector('[data-slider-val="'+id+'"]');
      if(lbl)lbl.textContent=val+(c?.unit?" "+c.unit:"");
    });
    const outBox=box.querySelector("[data-slider-out]");
    if(outBox)outBox.innerHTML=v.outputs.map(o=>{
      const res=evalSafeExpr(o.expr,vars);
      const txt=res===null?"Undefined":(o.decimals!==undefined?res.toFixed(o.decimals):String(Number(res.toFixed(3))))+(o.unit?" "+o.unit:"");
      return '<div class="edu-out-row"><span>'+esc(o.label)+'</span><output>'+esc(txt)+'</output></div>';
    }).join("");
  });
}
function renderVisual(v,idx){
  if(!v)return "";
  let inner="";
  if(v.type==="chart")inner=renderChartVisual(v);
  else if(v.type==="diagram")inner=renderDiagramVisual(v);
  else if(v.type==="flowchart")inner=renderFlowchartVisual(v);
  else if(v.type==="timeline")inner=renderTimelineVisual(v);
  else if(v.type==="tree")inner='<ul class="edu-tree">'+renderTreeBranch(v.root)+'</ul>';
  else if(v.type==="matrix")inner=renderMatrixVisual(v);
  else if(v.type==="slider")inner=renderSliderVisual(v,idx);
  if(!inner)return "";
  return '<figure class="edu-visual" data-visual="'+esc(v.type)+'"><b>'+esc(v.title)+'</b>'+inner+(v.caption?'<figcaption>'+esc(v.caption)+'</figcaption>':"")+'</figure>';
}
function setExplorerStep(idx,stepIdx){
  const steps=sectionByKey(idx)?.explorer?.steps;
  if(!steps||!steps.length)return;
  const n=Math.max(0,Math.min(steps.length-1,stepIdx));
  const sel=$("#step-"+idx),det=$("#detail-"+idx),st=$("#state-"+idx);
  if(sel)sel.value=String(n);
  if(det)det.textContent=steps[n].detail;
  if(st){st.textContent=steps[n].state||"";st.hidden=!steps[n].state;}
}
function sections(lesson,prefix="") {
  return lesson.sections.map((s, j) => {const i=prefix+j;return '<section'+(s.kind?' class="edu-sec" data-kind="'+esc(s.kind)+'"':"")+'>'+
      (s.kind&&sectionKindLabels[s.kind]?'<span class="tag edu-kind">'+esc(sectionKindLabels[s.kind])+'</span>':"")+
      '<h3>' + esc(s.title) + '</h3><p>' + esc(s.text) + '</p>' +
      (s.definition?'<dl class="edu-def"><dt>'+esc(s.definition.term)+'</dt><dd>'+esc(s.definition.meaning)+'</dd></dl>':"") +
      visualSection(s) + table(s.table) +
      (s.code ? '<pre><code>' + esc(s.code) + '</code></pre>' : "") +
      (s.output ? '<div class="edu-output"><span>Expected output</span><pre><code>' + esc(s.output) + '</code></pre></div>' : "") +
      renderVisual(s.visual, i) +
      (s.simulation === "regression" ? simulation() : "") +
      (Array.isArray(s.explorer?.steps) && s.explorer.steps.length ?
        '<div class="sim edu-explorer"><b>' + esc(s.explorer.title) + '</b><div class="edu-step-bar"><label class="formlabel" for="step-' + i +
        '">Explore each step</label><div class="actions"><button type="button" class="btn alt" data-action="step" data-i="'+i+'" data-d="-1">Previous</button>'+
        '<select id="step-' + i + '" class="sel" data-explore="' + i + '">' + s.explorer
        .steps.map((x, k) => '<option value="' + k + '">' + (k + 1) + '. ' + esc(x.label) + '</option>').join("") +
        '</select><button type="button" class="btn alt" data-action="step" data-i="'+i+'" data-d="1">Next</button></div></div><p id="detail-' + i + '">' +
        esc(s.explorer.steps[0].detail) + '</p>' +
        (s.explorer.steps.some(x=>x.state)?'<pre id="state-'+i+'" class="edu-state"'+(s.explorer.steps[0].state?'':' hidden')+'>'+esc(s.explorer.steps[0].state||"")+'</pre>':"") +
        '</div>' : "") +
      (Array.isArray(s.expandables)&&s.expandables.length?'<div class="edu-expandables">'+s.expandables.map(x=>'<details class="edu-more"><summary>'+esc(x.title)+'</summary><p>'+esc(x.body)+'</p></details>').join("")+'</div>':"") +
      '</section>';})
    .join("");
}

function renderLesson() {
  const lesson = state.lessons[activeKey()];
  if (!lesson) return renderRoadmap();
  return hero("Stage A · Lesson " + (state.current + 1), lesson.title, sourceTextPlain(lesson.refs)) + combo(panel(
    "", '<div class="prose">' + sections(lesson) + '</div>') + panel("", '<div class="actions">' +
    (state.current>0?action("prevlesson","Previous lesson","alt"):"") + action("toroad","Roadmap","alt") + action(
    "starttest", "Start Lesson Assessment",
    "primary", "arrow") + modeTag(isOff()||Boolean(state.tests[activeKey()])) +
    localButton("flag-issue","Flag Issue","alt flag-btn",'data-surface="lesson" data-lesson="'+esc(activeKey())+'"') + '</div>'), panel("Lesson scope", '<div class="metas"><span class="tag">' + esc(lesson
    .difficulty) + '</span>' + (lesson.supplementary?'<span class="tag">Supplementary</span>':"") + '</div>' + simpleList(lesson.topics), "simple-side"));
}

function sourceTextPlain(a) {
  return list(a).join(" · ");
}

function renderTest() {
  const t = currentTest();
  if (!t) return renderRoadmap();
  return hero(activeKey().startsWith("mock") ? "Final examination" : "Stage B · Assessment", t.title, t.subject) + combo(
    assessment(t) + submission(t) + assessmentTools(), progressCard(t));
}

function selectedResult() {
  const entries=currentResultEntries();
  return entries.find(([key])=>key===state.last)?.[1] || entries.at(-1)?.[1];
}

function nextPreview(result) {
  if (result.k.startsWith("mock")) return "";
  const index = nextLessonIndex(state, Number(result.k.slice(7)));
  const lesson = state.lessons["lesson-" + index];
  if (!lesson) return "";
  const opening = lesson.sections[0];
  return '<section class="panel prose"><div class="section-label">Next lesson · Stage A</div><h2 class="block">' +
    esc(lesson.title) + '</h2><section><h3>' + esc(opening.title) + '</h3><p>' + esc(opening.text) +
    '</p></section></section>';
}

function renderResults() {
  const r = selectedResult();
  if (!r) return renderRoadmap();
  const test = state.tests[r.k],
    items = leaves(test),
    all=currentResultEntries(),
    [sum,possible,allocated]=cumulativeReviewed(),
    reviewed=reviewedMarks(r,test),
    progress=courseProgress();
  const history = all.map(([k,z])=>'<option value="'+esc(k)+'" '+(k===r.k?"selected":"")+'>'+
    esc(state.tests[k].title)+' · '+z.earned+'/'+reviewedMarks(z,state.tests[k])+' reviewed</option>').join("");
  const rows = r.rows.map((row, i) => '<tr><td>' + esc(items[i].label) + '</td><td>' + (row.earned??"Pending") + ' / ' + items[i]
    .marks + '</td><td>' + esc(row.feedback) + '</td></tr>').join("");
  const detail = r.rows.map((row, i) => resultDetail(items[i], row, r.answers[items[i].key], items[i], "", r.k)).join("");
  const nextIndex=r.k.startsWith("mock")?-1:nextLessonIndex(state,Number(r.k.slice(7)));
  const next = r.k.startsWith("mock") ? action("toroad", "View roadmap") : action("continue", "Continue to " + (nextIndex >= state.plan.lessons.length ? "mock exam" : "next lesson"), "primary", "arrow");
  return hero("Exam feedback", "Your results", test.title) + combo(panel("",
      '<div class="row"><div><span class="tiny">Reviewed marks</span><div class="score">'+r.earned+' / '+reviewed+
      '</div></div><span class="marks">'+(reviewed?Math.round(r.earned/reviewed*100)+'%'+(reviewed<r.max?' provisional':''):'Awaiting marking')+
      '</span></div><p class="caption">'+reviewed+' of '+r.max+' marks reviewed.</p><div class="progress"><span style="width:'+(reviewed?r.earned/reviewed*100:0)+
      '%"></span></div><label for="history" class="formlabel">Assessment history</label><select id="history" class="sel">' +
      history + '</select>') + panel("Marking breakdown",
      '<div class="scrollbox" tabindex="0" role="region" aria-label="Assessment feedback table"><table class="feedbacktable"><thead><tr><th>Question</th><th>Marks</th><th>Feedback</th></tr></thead><tbody>' +
      rows + '</tbody></table></div><div class="review">' + detail + '</div>') + panel("Revision priorities",
      simpleList(r.priorities) + (r.worked ? '<p class="feedback">' + esc(r.worked) + '</p>' : "")) +
    (state.nextFailure ? '<div class="error">Your score is saved. ' + esc(state.nextFailure) + '</div>' : "") +
    nextPreview(r) + panel("", "<div class='actions'>" + next + localButton("flag-issue","Flag Issue","alt flag-btn",'data-surface="results" data-lesson="'+esc(r.k)+'"') + "</div>"), panel("Cumulative score",
      '<div class="tally">'+(possible?Math.round(sum/possible*100)+'%'+(possible<allocated?' provisional':''):'Awaiting marking')+
      '</div><p class="caption">'+sum+' / '+possible+' marked points; '+possible+' of '+allocated+' possible marks reviewed across '+all.length+' assessments.</p>'+
      progressSummary(progress.lessons,"Lesson")+progressSummary(progress.mocks,"Mock exam"),
      "simple-side") + panel("Strengths", simpleList(r.strengths), "simple-side") + panel("To revisit",
      simpleList(r.weaknesses), "simple-side"));
}
