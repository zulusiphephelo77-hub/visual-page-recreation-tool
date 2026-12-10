"use strict";
const MAX_UPLOAD_BYTES = 16 * 1024 * 1024;
let catalogKey = "folio.library.v2";
let activeUser = null;
function getHostBridge() {
  try {
    if (typeof window === "undefined") return null;
    return (window.parent && window.parent !== window && window.parent.folioHost) || window.folioHost || null;
  } catch { return null; }
}
const userPrefix = () => activeUser?.id ? "folio.u." + activeUser.id + "." : "";
const roomStorageKey = (kind, id) => activeUser?.id ? "folio.u." + activeUser.id + ".room." + kind + "." + id : "folio.room." + kind + "." + id;
const flagsStorageKey = () => activeUser?.id ? "folio.u." + activeUser.id + ".flags.v1" : "folio.flags.v1";
const dbStorageName = () => activeUser?.id ? "folio-tutor-materials-" + activeUser.id : "folio-tutor-materials";
function syncKeyFor(localKey) {
  const pre = userPrefix();
  if (!pre) return localKey;
  if (localKey === catalogKey) return "catalog";
  if (localKey === flagsStorageKey()) return "flags";
  if (localKey.startsWith("grade/attempt/" + pre)) return "grade/attempt/" + localKey.slice(("grade/attempt/" + pre).length);
  if (localKey.startsWith("attempt/" + pre)) return "attempt/" + localKey.slice(("attempt/" + pre).length);
  if (localKey.startsWith(pre)) return localKey.slice(pre.length);
  return localKey;
}
function applyUserNamespace(user) {
  activeUser = user?.id ? { id: String(user.id), email: String(user.email || ""), isOwner: Boolean(user.isOwner), allowed: Boolean(user.allowed) } : null;
  catalogKey = activeUser ? "folio.u." + activeUser.id + ".library.v2" : "folio.library.v2";
  if (typeof Materials !== "undefined" && typeof Materials.setDatabase === "function") Materials.setDatabase(dbStorageName());
}
const cloudPushTimers = new Map();
function queueCloudPush(kind, recordKey, payload, opts = {}) {
  const host = getHostBridge();
  if (!activeUser?.id || typeof host?.pushRecord !== "function") return;
  const uidSnapshot = activeUser.id;
  const send = () => {
    cloudPushTimers.delete(recordKey);
    if (activeUser?.id !== uidSnapshot) return;
    void host.pushRecord({
      recordKey, kind, payload,
      ...(opts.fileName !== undefined ? { fileName: opts.fileName } : {}),
      ...(opts.fileSize !== undefined ? { fileSize: opts.fileSize } : {})
    }).catch(() => {});
  };
  if (opts.immediate) { clearTimeout(cloudPushTimers.get(recordKey)); send(); return; }
  clearTimeout(cloudPushTimers.get(recordKey));
  cloudPushTimers.set(recordKey, setTimeout(send, 250));
}
let ownerMigrationDone = new Set();
function migrateOwnerLegacyData() {
  if (!activeUser?.id || !activeUser.isOwner || ownerMigrationDone.has(activeUser.id)) return false;
  if (typeof localStorage === "undefined") return false;
  const targetCatalog = catalogKey;
  const existing = localStorage.getItem(targetCatalog);
  const legacyCat = localStorage.getItem("folio.library.v2");
  if (legacyCat === null) return false;
  // Only migrate if owner's namespaced catalog is missing or still completely empty.
  if (existing !== null) {
    try {
      const parsed = JSON.parse(existing);
      if (parsed.files?.length || parsed.folders?.length || parsed.packs?.length) {
        ownerMigrationDone.add(activeUser.id);
        return false;
      }
    } catch { return false; }
  }
  const pre = userPrefix();
  const keysToCopy = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith("folio.room.")) keysToCopy.push(k);
  }
  try {
    localStorage.setItem(targetCatalog, legacyCat);
    for (const k of keysToCopy) {
      const dest = pre + k.slice(6); // "folio.room.X" -> "folio.u.<id>.room.X"
      if (localStorage.getItem(dest) === null) localStorage.setItem(dest, localStorage.getItem(k));
    }
    ownerMigrationDone.add(activeUser.id);
  } catch { return false; }
  if (typeof Materials !== "undefined" && typeof Materials.readFromDatabase === "function") {
    const uidSnap = activeUser.id;
    void Materials.readFromDatabase("folio-tutor-materials").then(async rows => {
      if (activeUser?.id !== uidSnap || !rows.length) return;
      for (const rec of rows) {
        try {
          let next = rec;
          if (typeof rec?.id === "string" && rec.id.startsWith("attempt/folio.room.")) {
            const suffix = rec.id.slice("attempt/folio.".length);
            const nextScope = pre + (rec.scope || "").slice(6);
            next = { ...rec, id: "attempt/" + pre + suffix, scope: nextScope };
          } else if (typeof rec?.id === "string" && rec.id.startsWith("grade/attempt/folio.room.")) {
            const suffix = rec.id.slice("grade/attempt/folio.".length);
            next = { ...rec, id: "grade/attempt/" + pre + suffix };
          }
          const already = await Materials.get(next.id);
          if (!already) await Materials.put(next);
        } catch {}
      }
      if (activeUser?.id === uidSnap && sessionKey) hydrateDrafts({ preserveHistory: true });
    }).catch(() => {});
  }
  return true;
}
async function syncFromCloud() {
  const host = getHostBridge();
  if (!activeUser?.id || typeof host?.pullSync !== "function") return false;
  const uidSnap = activeUser.id, pre = userPrefix();
  let res;
  try { res = await host.pullSync(); } catch { return false; }
  if (!res?.ok || !Array.isArray(res.records) || !res.records.length || activeUser?.id !== uidSnap) return false;
  let changed = false;
  for (const row of res.records) {
    if (!row || typeof row.record_key !== "string") continue;
    try {
      const raw = typeof row.payload === "string" ? row.payload : JSON.stringify(row.payload);
      if (row.kind === "catalog" && !catalogWriteConflict && !catalogRestoreError) {
        const cur = localStorage.getItem(catalogKey);
        const remote = validateCatalogRecord(JSON.parse(raw));
        const curObj = cur ? validateCatalogRecord(JSON.parse(cur)) : freshCatalog();
        const curEmpty = !curObj.files.length && !curObj.folders.length && !curObj.packs.length;
        const remoteHas = remote.files.length || remote.folders.length || remote.packs.length;
        if ((curEmpty && remoteHas) || (cur !== raw && remoteHas && remote.folders.length >= curObj.folders.length && remote.files.length >= curObj.files.length)) {
          localStorage.setItem(catalogKey, raw);
          observedCatalogBytes = raw;
          changed = true;
        }
      } else if (row.kind === "workspace") {
        const lk = pre + row.record_key;
        if (!failedWorkspaceWrites.has(lk) && !workspaceWriteConflicts.has(lk) && localStorage.getItem(lk) !== raw) {
          validateWorkspaceRecord(JSON.parse(raw));
          localStorage.setItem(lk, raw);
          observedWorkspaceBytes.set(lk, raw);
          changed = true;
        }
      } else if (row.kind === "draft") {
        const lk = pre + row.record_key;
        if (!failedDraftWrites.has(lk) && !draftWriteConflicts.has(lk) && localStorage.getItem(lk) === null) {
          localStorage.setItem(lk, raw);
          observedDraftBytes.set(lk, raw);
          changed = true;
        }
      } else if (row.kind === "flags") {
        const lk = flagsStorageKey();
        if (localStorage.getItem(lk) === null) { localStorage.setItem(lk, raw); changed = true; }
      } else if (row.kind === "document" || row.kind === "pack") {
        const rec = JSON.parse(raw);
        if (rec?.id) {
          const cur = await Materials.get(rec.id);
          if (!cur || (!cur.units?.length && rec.units?.length)) {
            await Materials.put(cur ? { ...cur, ...rec } : rec);
            changed = true;
          }
        }
      } else if (row.kind === "attempt") {
        const rec = JSON.parse(raw);
        if (rec?.id && rec.scope) {
          const normScope = rec.scope.startsWith(pre) ? rec.scope : pre + rec.scope.replace(/^folio\.(?:u\.[^.]+\.)?/, "");
          const normId = rec.id.startsWith("attempt/" + pre) ? rec.id : "attempt/" + normScope + "/" + rec.id.split("/").at(-1);
          const next = { ...rec, id: normId, scope: normScope };
          if (!(await Materials.get(next.id))) { await Materials.put(next); changed = true; }
        }
      } else if (row.kind === "grade") {
        const rec = JSON.parse(raw);
        if (rec?.id && rec.result) {
          const parts = rec.id.replace(/^grade\/attempt\//, "").split("/");
          const normScope = parts[0].startsWith(pre) ? parts[0] : pre + parts[0].replace(/^folio\.(?:u\.[^.]+\.)?/, "");
          const normId = "grade/attempt/" + normScope + "/" + parts.at(-1);
          const next = { ...rec, id: normId };
          const cur = await Materials.get(next.id);
          if (!cur || (next.result.markedMax ?? 0) > (cur.result?.markedMax ?? 0)) {
            await Materials.put(next);
            changed = true;
          }
        }
      }
    } catch {}
  }
  if (changed && activeUser?.id === uidSnap) {
    restoreCatalog();
    syncLocation();
  }
  return changed;
}
function setFolioUser(user) {
  for (const t of cloudPushTimers.values()) clearTimeout(t);
  cloudPushTimers.clear();
  stopExamTimer();
  clearPreview();
  failedWorkspaceWrites.clear();
  observedWorkspaceBytes.clear();
  workspaceWriteConflicts.clear();
  failedDraftWrites.clear();
  failedDraftReads.clear();
  observedDraftBytes.clear();
  draftWriteConflicts.clear();
  failedSubmissionWrites.clear();
  sourceStatuses.clear();
  catalogWriteConflict = null;
  catalogRestoreError = null;
  workspaceRestoreError = null;
  observedCatalogBytes = undefined;
  pendingUpload = null;
  pendingPackImport = null;
  room = null;
  sessionKey = "";
  pack = null;
  packLoad = null;
  state = fresh();
  attemptRows = [];
  openAttempt = null;
  historyLoad = null;
  historyOwner = null;
  historyStatus = "idle";
  problem = "";
  retry = null;
  applyUserNamespace(user);
  if (activeUser?.isOwner) migrateOwnerLegacyData();
  restoreCatalog();
  if (typeof location !== "undefined" && location.hash) history.replaceState(null, "", "#");
  syncLocation();
  if (activeUser?.id) void syncFromCloud();
}
if (typeof window !== "undefined") {
  window.setFolioUser = setFolioUser;
  window.onFolioHostReady = nextUser => {
    if (!nextUser?.id || nextUser.id !== activeUser?.id) return;
    activeUser = { ...activeUser, isOwner: Boolean(nextUser.isOwner), allowed: Boolean(nextUser.allowed) };
    if (activeUser.isOwner && migrateOwnerLegacyData()) {
      restoreCatalog();
      syncLocation();
    }
    void syncFromCloud();
  };
}
const ROLE = Object.freeze({
  STUDY_GUIDE: "Study guide",
  TEXTBOOK: "Textbook",
  LECTURE_NOTES: "Lecture notes",
  EXAM_POINTERS: "Exam pointers",
  QUESTION_BANK: "Question bank",
  PREVIOUS_EXAM: "Previous examination",
  PRACTICE_TEST: "Practice test",
  MARKING_MEMO: "Marking memorandum",
  SUPPLEMENTARY: "Supplementary material"
});
// Universal roles first. Legacy SDS600 roles stay selectable so no existing
// document, stored role value or historical assessment is invalidated.
const roles = [
  ROLE.STUDY_GUIDE, ROLE.TEXTBOOK, ROLE.LECTURE_NOTES,
  ROLE.EXAM_POINTERS, ROLE.QUESTION_BANK, ROLE.PREVIOUS_EXAM,
  ROLE.PRACTICE_TEST, ROLE.MARKING_MEMO, ROLE.SUPPLEMENTARY,
  "Calculation test", "Programming test", "Supplementary notes"
];
const rolePriority = Object.freeze({
  [ROLE.EXAM_POINTERS]: 0,
  [ROLE.STUDY_GUIDE]: 1,
  [ROLE.TEXTBOOK]: 2,
  [ROLE.LECTURE_NOTES]: 3,
  [ROLE.PREVIOUS_EXAM]: 4,
  [ROLE.QUESTION_BANK]: 5,
  [ROLE.MARKING_MEMO]: 6,
  [ROLE.PRACTICE_TEST]: 7,
  [ROLE.SUPPLEMENTARY]: 8,
  "Calculation test": 7,
  "Programming test": 7,
  "Supplementary notes": 8
});
function roleRank(role) {
  return Object.prototype.hasOwnProperty.call(rolePriority, role)
    ? rolePriority[role] : 9;
}
const accepts =
  ".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.tsv,.json,.py,.cpp,.c,.h,.cs,.java,.js,.jsx,.ts,.tsx,.go,.rs,.sql,.r,.css,.html,.xml,.yaml,.yml,.sh,.log,.png,.jpg,.jpeg,.webp,.gif,.bmp";
let catalog, room = null,
  area = "library",
  tab = "chat",
  listing = "documents",
  filterFolder = "",
  search = "";
let readerIndex = 0,
  previewSource = null,
  previewUrl = "",
  readToken = 0,
  pack = null,
  signature = "";
let packLoad=null;
const freshCatalog = () => ({
  files: [],
  folders: [],
  packs: [],
  legacy: false
});
const sdsFolderId = "sds600-study-materials";
const legacyArchiveLabels = Object.freeze({mcq:"MCQ quick revision",math:"Mathematics calculations",python:"Python programming"});
const isSDSRoom = id => typeof id === "string" && (id === "sds600" || id.startsWith("sds600-"));
const packSubject = pack => pack.subject || pack.name || "Imported subject";
const subjectKey = value => String(value || "").toLowerCase()
  .replace(/\b(?:previous\s+)?(?:course\s+)?(?:revision|version)\s+v?\d+\b/g, " ")
  .replace(/\bv\d+\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
function workspaceFolderId() {
  if (room?.kind === "folder") return room.id;
  if (room?.kind === "pack" && isSDSRoom(room.id)) return sdsFolderId;
  if (room?.kind === "pack" && catalog.packs.some(p => p.id === room.id)) return room.id;
  return "";
}
function editableFolder() {
  const id = workspaceFolderId();
  if (!id) return null;
  return catalog.folders.find(f => f.id === id) || catalog.packs.find(p => p.id === id) || null;
}
const scopeTitle = () => {
  if (room?.kind === "pack" && isSDSRoom(room.id))
    return catalog.folders.find(f => f.id === sdsFolderId)?.name || room.name || "SDS600 · Statistics for Data Science";
  return room?.name || "My library";
};
const visibleFiles = () => room?.kind === "doc" ? catalog.files.filter(f => f.id === room.id) :
  workspaceFolderId() ? catalog.files.filter(f => f.folder === workspaceFolderId()) : [];

function validateCatalogRecord(record) {
  const validObject=value=>value!==null && typeof value==="object" && !Array.isArray(value);
  const invalid=()=>{throw Error("The saved library catalog has an invalid structure.");};
  if (!validObject(record)) invalid();
  for (const key of ["files","folders","packs"]) {
    if (!Array.isArray(record[key])) invalid();
    const ids=new Set();
    for (const item of record[key]) {
      if (!validObject(item) || typeof item.id!=="string" || !item.id ||
          ids.has(item.id) || (key==="packs" ? typeof (item.name||item.subject)!=="string" : typeof item.name!=="string")) invalid();
      ids.add(item.id);
    }
  }
  return record;
}
let observedCatalogBytes;
function catalogSave() {
  if (catalogRestoreError) throw Error("Library restoration is required before saving.");
  if (catalogWriteConflict) throw Error("Library changed in another tab. Back up the conflicting change and reload the saved library before retrying.");
  const next=JSON.stringify(catalog);
  if (observedCatalogBytes!==undefined) {
    const current=localStorage.getItem(catalogKey);
    if (current!==observedCatalogBytes && current!==next) {
      catalogWriteConflict={candidate:next,original:current};
      updateSaved();
      throw Error("Library changed in another tab. The newer catalog is protected; back up your change and reload the saved library.");
    }
  }
  localStorage.setItem(catalogKey,next);
  if (observedCatalogBytes!==undefined) observedCatalogBytes=next;
  queueCloudPush("catalog","catalog",next,{immediate:true});
}
function recoverCatalogConflict() {
  if (!catalogWriteConflict) return false;
  const raw=localStorage.getItem(catalogKey);
  if (raw===null) throw Error("The saved library is missing. Keep your backup and do not clear browser data.");
  const candidate=validateCatalogRecord(JSON.parse(raw));
  // Publish only after a successful read; never write a replacement here.
  catalog=candidate;
  observedCatalogBytes=raw;
  catalogWriteConflict=null;
  problem="";
  retry=null;
  return true;
}
function workspaceWriteBackup() {
  return JSON.stringify({
    workspaces:Object.fromEntries(failedWorkspaceWrites),
    unsavedAnswers:Object.fromEntries(failedDraftWrites),
    unsavedSubmissions:[...failedSubmissionWrites.values()]
  },null,2);
}
function writeRecoveryReadOnly() {
  return Boolean(catalogRestoreError || workspaceRecoveryActive() ||
    (packLoad && !pack && packLoad.workspace===state && packLoad.scope===sessionKey));
}
function writeRecoveryPanel() {
  const actions=[],readOnly=writeRecoveryReadOnly();
  if (failedWorkspaceWrites.size || failedDraftWrites.size) {
    actions.push('<p>Some changes are not saved. Download unsaved workspace metadata and failed answer writes before closing or refreshing Folio. Your browser may warn you before leaving, but cannot guarantee recovery. A conflicting record will not be overwritten by retry.</p>'+
      localButton("export-unsaved-workspaces","Download unsaved workspace data")+
      (!readOnly && failedWorkspaceWrites.has(sessionKey)?localButton("retry-workspace-write","Retry workspace save"):"")+
      (!readOnly && workspaceWriteConflicts.has(sessionKey)?localButton("reload-workspace-conflict","Reload saved workspace"):"")+
      (!readOnly && state.view==="test" && ["assessment","assessments","teach"].includes(tab) && conflictingDraftParts(currentTest()).length
        ?localButton("reload-draft-conflict","Reload conflicting saved answers"):""));
  }
  if (failedSubmissionWrites.size) {
    actions.push('<p>A frozen submission has not been verified as saved. Your original submitted answers are retained in this tab. Download them before leaving; retry uses the original submission ID, not your edited draft.</p>'+
      localButton("export-unsaved-submissions","Download unsaved submissions")+
      (!readOnly && state.view==="test" && currentFailedSubmission()?
        (submissionHistoryConflicts.has(currentFailedSubmission())
          ?localButton("review-conflicting-submission","Review saved submission","primary")
          :localButton("retry-frozen-submission","Retry frozen submission","primary")):"")+
      [...failedSubmissionWrites.values()].map(snapshot=>'<p>'+esc(snapshot.test.title)+' · '+esc(snapshot.scope)+' '+(readOnly?"":localButton("discard-frozen-submission","Discard unsaved copy","alt",'data-id="'+esc(snapshot.id)+'"'))+'</p>').join(""));
  }
  if (pendingUpload?.queue.length) {
    const batch=pendingUpload;
    const destination=readOnly?null:catalog?.folders.find(f=>f.id===batch.folder)||catalog?.packs.find(p=>p.id===batch.folder);
    actions.push('<p>Unfinished uploads · '+esc(batch.destination)+' ('+batch.queue.length+' remaining). Keep the original files or download them before leaving. Completed documents are not affected.</p>'+
      (!readOnly && !catalogWriteConflict && (!batch.folder || destination)?localButton("retry-uploads","Retry original uploads","primary"):"")+
      batch.queue.map(item=>'<p>'+esc(item.meta.name)+' '+localButton("download-queued-upload","Download original file","alt",'data-id="'+esc(item.meta.id)+'"')+'</p>').join("")+
      (readOnly?"":localButton("discard-uploads","Discard unfinished upload queue")));
  }
  if (pendingPackImport) {
    const item=pendingPackImport;
    actions.push('<p>Unfinished study pack import · '+esc(item.meta?.name||item.file.name||"Study pack")+
      '. Keep or download the original file before leaving.</p>'+
      (!readOnly && !catalogWriteConflict?localButton("retry-pack-import","Retry original pack import","primary"):"")+
      localButton("download-pack-import","Download original study pack")+
      (readOnly?"":localButton("discard-pack-import","Discard unfinished pack import")));
  }
  if (catalogWriteConflict) actions.push('<p>The library changed in another tab. Download your conflicting catalog metadata before closing or refreshing Folio. Reload the newer catalog, then reapply your change or select the original file again.</p>'+
    localButton("export-catalog-conflict","Download conflicting catalog")+
    (readOnly?"":localButton("recover-catalog-conflict","Reload saved library","primary")));
  return actions.length?panel("Unsaved changes",'<div role="alert">'+
    (readOnly?'<p>Backups are available while restoration is blocked. Restore the original record before retrying saves or discarding unsaved work.</p>':"")+
    actions.join("")+'</div>'):"";
}
function refreshWriteRecovery() {
  const target=$("#write-recovery");
  if (!target) return;
  const html=writeRecoveryPanel();
  if (target.folioRecoveryHTML!==html) {
    target.innerHTML=html;
    target.folioRecoveryHTML=html;
  }
}
// Read and validate before abandoning the stale visit. Invalid or missing
// durable data must leave its unsaved candidate and write guard intact.
function readWorkspaceConflict(scope) {
  if (!scope || scope!==sessionKey || !workspaceWriteConflicts.has(scope) ||
      !failedWorkspaceWrites.has(scope)) return null;
  const raw=localStorage.getItem(scope);
  if (raw===null) throw Error("The saved workspace is missing. Your unsaved data is still available to download.");
  return {raw,record:validateWorkspaceRecord(JSON.parse(raw))};
}

function localButton(id, label, cls = "alt", extra = "", symbol = "") {
  return '<button type="button" class="btn ' + cls + '" data-library="' + id + '" ' + extra + '>' + (symbol ? icon(
    symbol) : "") + esc(label) + '</button>';
}

function folderOptions(chosen, lead = "Keep separate") {
  const folders = [...catalog.folders, ...catalog.packs.filter(p => !catalog.folders.some(f => f.id === p.id))];
  return '<option value="">' + esc(lead) + '</option>' + folders.map(f => '<option value="' + esc(f.id) +
    '" ' + (f.id === chosen ? "selected" : "") + '>' + esc(f.name || packSubject(f)) + '</option>').join("");
}

function migrateLibrary(read=key=>localStorage.getItem(key)) {
  const current = read(catalogKey);
  if (current!==null) return validateCatalogRecord(JSON.parse(current));
  const lib = freshCatalog(),
    raw = activeUser?.id ? null : read("folio.exam-workspace.v1");
  if (raw!==null) {
    const old = validateWorkspaceRecord(JSON.parse(raw));
    if (old.plan || old.files?.length || old.chats?.length || Object.keys(old.answers || {}).length) {
      const id = "imported-workspace";
      lib.folders.push({
        id,
        name: old.plan?.subject || "Previous workspace"
      });
      lib.files = (old.files || []).map(f => ({
        ...f,
        folder: id,
        role: f.role === "Learning material" ? "Study guide" : f.role
      }));
      for (const t of Object.values(old.tests || {})) {
        const prefix = "folio.room.folder." + id + "/draft/" + encodeURIComponent(t.id) + "/";
        // A previous interrupted migration may already have newer drafts.
        for (const [k,v] of Object.entries(old.answers?.[t.id] || {}))
          if (localStorage.getItem(prefix+k)===null) localStorage.setItem(prefix+k,JSON.stringify(v));
      }
      const copy = JSON.stringify({
        ...old,
        ready: true,
        files: lib.files,
        view: ["check", "materials"].includes(old.view) ? "materials" : old.view
      });
      const dest = "folio.room.folder." + id;
      const existing=localStorage.getItem(dest);
      if (existing===null) {
        localStorage.setItem(dest,copy);
        if (localStorage.getItem(dest)!==copy) throw Error("Your previous workspace could not be copied. The original is still available.");
      } else validateWorkspaceRecord(JSON.parse(existing));
      lib.legacy = true;
    }
  }
  return validateCatalogRecord(lib);
}

function restoreCatalog() {
  const previous=catalogRestoreError;
  let sourceKey=previous?.key||catalogKey, raw=previous?.raw??null;
  let currentRaw=null;
  const read=key=>{
    const value=localStorage.getItem(key);
    if (value===null && previous?.key===key && previous.raw!==null)
      throw Error("The original library record is no longer readable.");
    if (key===catalogKey) currentRaw=value;
    sourceKey=key;
    raw=value;
    return value;
  };
  try {
    const candidate=migrateLibrary(read);
    // A fresh library belongs to the learner, not a bundled course.
    // Existing catalogs keep their original folders and namespace IDs.
    if (currentRaw===null) {
      // Publish only after the complete catalog has been committed.
      const next=JSON.stringify(candidate);
      const latest=localStorage.getItem(catalogKey);
      if (latest!==null) {
        // Another tab created the catalog while migration was reading legacy data.
        // Accept the existing valid catalog rather than replacing it.
        catalog=validateCatalogRecord(JSON.parse(latest));
        observedCatalogBytes=latest;
      } else {
        localStorage.setItem(catalogKey,next);
        catalog=candidate;
        observedCatalogBytes=next;
      }
    } else {
      catalog=candidate;
      observedCatalogBytes=currentRaw;
    }
    catalogRestoreError=null;
    catalogChecked=true;
    storageOK=true;
    problem="";
    retry=null;
    return true;
  } catch (e) {
    catalogRestoreError={key:sourceKey,raw,message:errorText(e)};
    catalogChecked=true;
    storageOK=false;
    return false;
  }
}

function startLibrary() {
  applyUserNamespace(getHostBridge()?.getUser?.() || null);
  if (activeUser?.isOwner) migrateOwnerLegacyData();
  restoreCatalog();
  window.addEventListener("hashchange", syncLocation);
  window.addEventListener("online", updateSaved);
  window.addEventListener("offline", updateSaved);
  syncLocation();
  if (activeUser?.id) void syncFromCloud();
}

function navigate(kind, id = "", next = "chat") {
  if (busy) return;
  const hash = kind === "library" ? "" : new URLSearchParams({
    kind,
    id,
    tab: next
  }).toString();
  if (location.hash.slice(1) === hash) syncLocation();
  else location.hash = hash;
}

function legacyPackId(id) {
  return ["sds600","sds600-v2","sds600-training"].includes(id) ||
    (typeof id==="string" && id.startsWith("sds600-mode-") && Object.hasOwn(legacyArchiveLabels,id.slice(12)));
}
function legacyPack(id) {
  if (id==="sds600") return SDS600Pack;
  if (id==="sds600-v2") return SDS600Expanded;
  if (id==="sds600-training") return getSDS600Training();
  return SDS600Modes.packs[id.slice(12)];
}
function legacyReady() {
  return typeof SDS600Pack!=="undefined" && typeof SDS600Expanded!=="undefined" &&
    typeof SDS600Memo!=="undefined" && typeof SDS600Modes!=="undefined" && typeof getSDS600Training==="function";
}
// Embedded source is bundled by the offline generator, never downloaded.
async function decodeEmbeddedArchive(embedded) {
  const encoding=embedded.getAttribute("data-encoding");
  if (!encoding) return JSON.parse(embedded.textContent); // earlier standalone releases
  if (encoding!=="gzip-base64") throw Error("Unknown embedded archive encoding.");
  if (typeof DecompressionStream!=="function")
    throw Error("This browser cannot unpack the offline archive. Open the same file in an up-to-date browser that supports gzip decompression.");
  const bytes=Uint8Array.from(atob(embedded.textContent),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const decoded=await new Response(stream).arrayBuffer();
  return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(decoded);
}
let legacyLoading=null, legacyStage=0;
function ensureLegacyArchive() {
  if (legacyReady()) return Promise.resolve();
  if (legacyLoading) return legacyLoading;
  const names=["sds600-v2.js","sds600-memo.js","sds600-modes.js"];
  legacyLoading=(async()=>{
    while(legacyStage<names.length) {
      const name=names[legacyStage];
      const embedded=document.querySelector('script[data-legacy="'+name+'"]');
      // Decode before adding the script; a corrupt payload must not advance
      // legacyStage. The same stage remains retryable after an error.
      const source=embedded?await decodeEmbeddedArchive(embedded):null;
      await new Promise((resolve,reject)=>{
        const script=document.createElement("script");
        if(embedded) {
          script.text=source;
          document.head.appendChild(script);
          resolve();
        } else {
          script.src=new URL(name,document.baseURI).href;
          script.onload=resolve;
          script.onerror=()=>{script.remove();reject(Error("Could not load archive: "+name));};
          document.head.appendChild(script);
        }
      });
      legacyStage++;
    }
    if(!legacyReady()) throw Error("Archive initialization failed. Reload Folio to retry.");
  })().finally(()=>{legacyLoading=null;});
  return legacyLoading;
}

function syncLocation(options={}) {
  if (busy) return;
  if (catalogRestoreError) {render();return;}
  const p = new URLSearchParams(location.hash.slice(1)),
    kind = p.get("kind"),
    id = p.get("id");
  if (kind==="folder" && id===sdsFolderId) {
    history.replaceState(null,"","#"+new URLSearchParams({kind:"pack",id:"sds600-training",tab:p.get("tab")||"teach"}).toString());
    return syncLocation(options);
  }
  let selection = null;
  if (kind === "doc") selection = catalog.files.find(f => f.id === id);
  if (kind === "folder") selection = catalog.folders.find(f => f.id === id);
  if (kind === "pack") selection = catalog.packs.find(f => f.id === id) || (Object.hasOwn(legacyArchiveLabels,id?.replace(/^sds600-mode-/,"")) && id.startsWith("sds600-mode-") ? {id,name:"SDS600 · "+legacyArchiveLabels[id.slice(12)]} : id === "sds600-training" ? {id,name:"SDS600 · Statistics for Data Science"} : id === "sds600-v2" ? { id, name: "SDS600 · Exam revision v2" } : id === "sds600" ? {
    id,
    name: "SDS600 · Statistics for Data Science"
  } : id === "regression" ? {
    id,
    name: "Linear regression"
  } : null);
  const nextKey = selection ? roomStorageKey(kind, id) : "";
  const recovering=options.retryRestore===true && workspaceRecoveryActive() && nextKey===sessionKey;
  const reloading=options.reloadConflict===true;
  // A recovery click may not act on a different workspace or a removed route.
  if (reloading && nextKey!==sessionKey) return;
  const replacement=reloading?readWorkspaceConflict(nextKey):null;
  if (reloading && !replacement) return;
  const changed = nextKey !== sessionKey || recovering || reloading;
  if (changed) {
    stopExamTimer();
    clearPreview();
    pack = null;
    packLoad = null;
    readerIndex = 0;
    if (sessionKey && !reloading) save();
    const original=recovering ? workspaceRestoreError : null;
    sessionKey = nextKey;
    workspaceRestoreError = null;
    problem = "";
    retry = null;
    state = fresh();
    storageOK=true;
    if (nextKey) {
      let raw=null;
      try {
        if (replacement) {
          state={...state,...replacement.record,answers:{},files:[]};
          observedWorkspaceBytes.set(nextKey,replacement.raw);
          failedWorkspaceWrites.delete(nextKey);
          workspaceWriteConflicts.delete(nextKey);
          // Failed per-answer writes remain owned by their exact keys.
        } else if (failedWorkspaceWrites.has(nextKey)) {
          // Never replace newer unsaved metadata with older persisted bytes.
          // Clone to keep async work from the previous visit obsolete.
          state={...state,...structuredClone(failedWorkspaceWrites.get(nextKey)),answers:{},files:[]};
          storageOK=false;
        } else {
          raw=localStorage.getItem(nextKey);
          if (raw===null && original)
            throw Error("The original workspace record is no longer readable.");
          if (raw!==null) state={...state,...validateWorkspaceRecord(JSON.parse(raw))};
          observedWorkspaceBytes.set(nextKey,raw);
        }
      } catch (e) {
        workspaceRestoreError={key:nextKey,raw:raw ?? original?.raw ?? null,message:errorText(e)};
        storageOK=false;
        problem="Could not restore this study session.";
      }
    }
    if (state.view === "check") state.view = "materials";
    if (kind === "pack" && id === "regression") pack = {
      ...Sample,
      mocks: [Sample.mock]
    };
  }
  room = selection ? {
    ...selection,
    kind
  } : null;
  area = room ? "workspace" : "library";
  if (room) state.files = visibleFiles();
  const requestedTab = p.get("tab");
  tab = ["overview", "chat", "documents", "roadmap", "teach", "assessment", "assessments", "results",
    "mock-exams", "revision"].includes(requestedTab) ? requestedTab : "overview";
  if (workspaceRecoveryActive()) {
    render();
    return;
  }
  if (room?.kind === "pack" && !pack) {
    if (legacyPackId(id)) {
      if (legacyReady()) pack=legacyPack(id);
      else {loadImportedPack(id);return;}
    } else if (state.plan?.offline) pack = state.plan;
    else {
      loadImportedPack(id);
      return;
    }
  }
  if (room?.kind === "pack") initPack();
  if (room && ["assessment", "assessments"].includes(tab) && state.view !== "test" && state.tests[activeKey()]) state.view = "test";
  if (room && tab === "results" && resultList().length) state.view = "results";
  if (room && tab === "roadmap") state.view = "roadmap";
  if (room && ["teach", "roadmap"].includes(tab) && ["results", "test"].includes(state.view)) state.view = state.lessons[activeKey()] ?
    "lesson" : state.plan ? "roadmap" : "materials";
  if (room && tab === "teach" && state.view === "roadmap" && state.lessons[activeKey()]) state.view = "lesson";
  if (changed) hydrateDrafts();
  render();
  // Explicit hash navigation replaced the old focused controls. Keep focus
  // inside the destination, without moving it on background refreshes.
  if(options?.type==="hashchange"){
    const activeTab=$('.room-tabs [aria-current="page"]');
    (activeTab||$("#main")).focus({preventScroll:true});
    activeTab?.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  const selected = visibleFiles()[readerIndex];
  if (!selected || !["chat","documents"].includes(tab)) clearPreview();
  else if (!previewSource || previewSource.id !== selected.id) loadReader(selected);
  if (tab === "documents") loadDocumentStatuses();
}

// A read belongs to one exact workspace visit. Repeated hash updates
// cannot create duplicate reads or publish another visit's result/error.
function loadImportedPack(id) {
  if (packLoad?.workspace===state && packLoad.scope===sessionKey && packLoad.id===id) {
    render();
    return packLoad.promise;
  }
  const request={workspace:state,scope:sessionKey,id,error:null,promise:null};
  packLoad=request;
  const owns=()=>packLoad===request && state===request.workspace &&
    sessionKey===request.scope && room?.kind==="pack" && room.id===id &&
    !catalogRestoreError && !workspaceRecoveryActive();
  request.promise=Promise.resolve().then(()=>legacyPackId(id)?ensureLegacyArchive().then(()=>({id:"pack/"+id,pack:legacyPack(id)})):Materials.get("pack/"+id)).then(record=>{
    if (!owns()) return false;
    if (!record?.pack || record.id!=="pack/"+id) throw Error("The imported study pack could not be found.");
    const validated=schemaPack(record.pack);
    pack=validated;
    initPack();
    hydrateDrafts();
    packLoad=null;
    syncLocation();
    return true;
  }).catch(error=>{
    if (owns()) {
      request.error=errorText(error);
      render();
    }
    return false;
  });
  render();
  return request.promise;
}
function initPack() {
  if (workspaceRecoveryActive() || !pack || state.plan) return;
  state.plan = {
    ...pack,
    id: "pack-" + room.id,
    offline: true
  };
  state.view = "roadmap";
  state.ready = true;
  save();
}

function clearPreview() {
  readToken++;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = "";
  previewSource = null;
  signature = "";
}
async function loadReader(f) {
  clearPreview();
  if (!f) return;
  const token = readToken;
  const owns = () => token === readToken && visibleFiles()[readerIndex]?.id === f.id && ["chat","documents"].includes(tab);
  try {
    const obj = await Materials.get(f.id);
    if (!owns()) return;
    previewSource = obj || {
      id: f.id,
      units: []
    };
    sourceStatuses.set(f.id, obj ? documentStatus(obj) : "Failed");
    if (obj?.blob && (/^image\//.test(obj.blob.type) || f.name.toLowerCase().endsWith(".pdf"))) previewUrl = URL
      .createObjectURL(obj.blob);
    paintReader();
    paintDocumentStatuses();
  } catch (e) {
    if (owns()) { clearPreview(); report(e); }
  }
}
// Source processing owns a specific visit, route and source selection.
// Hash navigation is deferred by run(), so check the hash even while busy.
function sourceRequest() {
  const workspace=state,scope=sessionKey,owner=catalog,course=state.plan;
  const hash=typeof location==="undefined"?null:location.hash;
  const files=state.files.slice();
  const signature=JSON.stringify(files.map(f=>[f.id,f.name,f.role,f.memoFor,f.folder]));
  const check=()=>{
    if (state!==workspace || sessionKey!==scope || catalog!==owner || state.plan!==course ||
        catalogRestoreError || workspaceRecoveryActive() ||
        (typeof location!=="undefined" && location.hash!==hash) ||
        JSON.stringify(state.files.map(f=>[f.id,f.name,f.role,f.memoFor,f.folder]))!==signature)
      throw Error("The original document request is no longer active. Reopen its subject and retry.");
  };
  return {files,check,ask:async(...args)=>{
    check();
    const result=await ask(...args);
    check();
    return result;
  },progress:text=>{check();progress(text);}};
}
// Roadmap and chat add their own immutable input selection to the source guard.
function ownedSourceRequest(inputMatches) {
  const source=sourceRequest();
  const owns=()=>{
    try {source.check();return inputMatches();}
    catch {return false;}
  };
  const check=()=>{
    if (!owns()) throw Error("The original request changed. Start the current operation again.");
  };
  return {...source,owns,check,ask:async(...args)=>{
    check();
    const result=await source.ask(...args);
    check();
    return result;
  },progress:text=>{check();source.progress(text);}};
}
const sourceStatuses = new Map();
let statusToken = 0;
function documentStatus(record) {
  return record?.units?.length ? "Ready" : record?.status==="Failed" ? "Failed" : record?.status==="Processing" ? "Processing" : "Uploaded";
}
function paintDocumentStatuses() {
  if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return;
  for (const badge of document.querySelectorAll("[data-doc-status]")) {
    const st = sourceStatuses.get(badge.dataset.docStatus) || "Checking…";
    badge.textContent = st;
    badge.dataset.status = st.toLowerCase();
  }
  for (const btn of document.querySelectorAll("[data-extract-id]")) {
    const st = sourceStatuses.get(btn.dataset.extractId) || "";
    const show = st === "Failed" || st === "Uploaded";
    btn.hidden = !show;
    btn.textContent = st === "Failed" ? "Retry extraction" : "Read document text";
  }
}
async function loadDocumentStatuses() {
  const token = ++statusToken, workspace = state, scope = sessionKey, files = visibleFiles().slice();
  const owns = () => token === statusToken && state === workspace && sessionKey === scope && tab === "documents";
  for (const f of files) {
    try {
      const rec = await Materials.get(f.id);
      if (!owns()) return;
      sourceStatuses.set(f.id, rec ? documentStatus(rec) : "Failed");
      paintDocumentStatuses();
    } catch {
      if (!owns()) return;
    }
  }
}
function sourceCacheBaseline(record) {
  return JSON.stringify([record?.id,record?.units,record?.digest,record?.blob?.size,record?.blob?.type,record?.status]);
}
async function saveSourceCache(record,baseline,request) {
  request.check();
  await Materials.put(record,current=>{
    request.check();
    if (!current || sourceCacheBaseline(current)!==baseline)
      throw Error("This source changed while it was being read. Retry using the latest saved document.");
  });
  request.check();
  queueCloudPush("document","doc/"+record.id,JSON.stringify({id:record.id,units:record.units||[],...(record.digest?{digest:record.digest}:{}),...(record.status?{status:record.status}:{})}));
}
async function readableSource(f,request=sourceRequest(),{skipFailed=false}={}) {
  request.check();
  if (!f || !request.files.some(source=>source.id===f.id))
    throw Error("Choose a document in the original subject.");
  const record = await Materials.get(f.id);
  request.check();
  if (!record) throw Error("The source is missing on this device: " + f.name);
  if (record.units?.length) {
    sourceStatuses.set(f.id, "Ready");
    return record;
  }
  if (skipFailed && record.status === "Failed") {
    sourceStatuses.set(f.id, "Failed");
    return null;
  }
  if (!record.blob) throw Error("Please upload " + f.name + " again to read its contents.");
  const baseline=sourceCacheBaseline(record);
  request.progress("Reading " + f.name + "…");
  // Persist lifecycle state for newly registered documents. Legacy records
  // retain their original guarded extraction path.
  let processing=record;
  if (record.status) {
    processing={...record,status:"Processing"};
    await saveSourceCache(processing,baseline,request);
    sourceStatuses.set(f.id, "Processing");
    if (previewSource?.id===f.id) {previewSource=processing;paintReader();}
    paintDocumentStatuses();
  }
  let units;
  try {
    units=await Materials.read(new File([record.blob],f.name,{type:record.blob.type}),request.ask,request.progress);
    request.check();
    if (!units?.some(u=>typeof u.text==="string" && u.text.trim()))
      throw Error("No readable material was found in "+f.name+".");
  } catch(error) {
    request.check();
    if (record.status) {
      const failed={...processing,status:"Failed"};
      await saveSourceCache(failed,sourceCacheBaseline(processing),request);
      sourceStatuses.set(f.id, "Failed");
      if (previewSource?.id===f.id) previewSource=failed;
      paintDocumentStatuses();
    }
    throw error;
  }
  const candidate={...record,units,...(record.status?{status:"Ready"}:{})};
  await saveSourceCache(candidate,sourceCacheBaseline(processing),request);
  sourceStatuses.set(f.id, "Ready");
  if (previewSource?.id===f.id) previewSource=candidate;
  paintDocumentStatuses();
  return candidate;
}

function report(e) {
  appendProblem(e);
  render();
}

function hintsFor(file) {
  const n = String(file || "").toLowerCase();
  if (/memo|marking|memorandum/.test(n)) return ROLE.MARKING_MEMO;
  if (/pointer|exam[\s_-]*scope|scope[\s_-]*guide/.test(n)) return ROLE.EXAM_POINTERS;
  if (/textbook/.test(n)) return ROLE.TEXTBOOK;
  if (/lecture|slides|presentation|class[\s_-]*notes/.test(n)) return ROLE.LECTURE_NOTES;
  if (/past[\s_-]*paper|previous[\s_-]*exam|exam[\s_-]*paper|exam[\s_-]*question/.test(n)) return ROLE.PREVIOUS_EXAM;
  if (/practice[\s_-]*test|practice[\s_-]*paper|mock[\s_-]*paper/.test(n)) return ROLE.PRACTICE_TEST;
  if (/question[\s_-]*bank|past[\s_-]*questions|question[\s_-]*set/.test(n)) return ROLE.QUESTION_BANK;
  if (/supplement|additional|extra[\s_-]*notes/.test(n)) return ROLE.SUPPLEMENTARY;
  if (/study[\s_-]*guide|revision[\s_-]*guide|guide/.test(n)) return ROLE.STUDY_GUIDE;
  if (/(?:^|[\s_-])notes(?:[\s_.-]|$)/.test(n)) return ROLE.LECTURE_NOTES;
  if (/python|programming|calculation|code|test/.test(n)) return ROLE.PRACTICE_TEST;
  return ROLE.STUDY_GUIDE;
}
// One queued file owns one new ID for the lifetime of its retryable operation.
function uploadQueue(files,folder) {
  return Array.from(files,file=>({
    file,
    meta:{id:uid(),name:file.name,role:hintsFor(file.name),folder,created:Date.now(),size:file.size},
    units:null,
    stored:false
  }));
}
function requireUploadCatalog(owner,folder) {
  if (catalogRestoreError || catalog!==owner) throw Error("The original library is no longer active.");
  if (folder && !owner.folders.some(f=>f.id===folder) && !owner.packs.some(p=>p.id===folder))
    throw Error("The destination subject is no longer available.");
}
// A failed catalog write is not proof that the inserted source is orphaned.
function canRollbackImport(owner,kind,id) {
  if (catalog!==owner || catalogRestoreError || catalogWriteConflict) return false;
  const referenced=record=>kind==="pack"
    ?record.packs.some(p=>p.id===id)||record.folders.some(f=>f.id===id)
    :record.files.some(f=>f.id===id);
  if (referenced(owner)) return false;
  try {
    const raw=localStorage.getItem(catalogKey);
    if (observedCatalogBytes!==undefined && raw!==observedCatalogBytes) return false;
    return raw===null || !referenced(validateCatalogRecord(JSON.parse(raw)));
  } catch {return false;}
}
function guardImportRollback(owner,kind,id) {
  if (!canRollbackImport(owner,kind,id))
    throw Error("The library changed before rollback. The stored original is protected.");
}
// Compare in bounded chunks so verifying a large original does not allocate
// two whole-file buffers on a low-memory device.
async function sameUploadBytes(a,b,check) {
  if (!a || !b || a.size!==b.size || a.type!==b.type ||
      typeof a.slice!=="function" || typeof b.slice!=="function") return false;
  for (let offset=0;offset<a.size;offset+=1048576) {
    const end=Math.min(a.size,offset+1048576);
    const left=new Uint8Array(await a.slice(offset,end).arrayBuffer());
    check();
    const right=new Uint8Array(await b.slice(offset,end).arrayBuffer());
    check();
    if (left.length!==right.length || left.some((value,i)=>value!==right[i])) return false;
  }
  return true;
}
async function recoverImportInsert(item,owner,record,verify,check) {
  // A rejection may mean the transaction did not commit, or that its
  // acknowledgement was lost. Never overwrite an existing record.
  if (item.insertUnverified) {
    const current=await Materials.get(record.id);
    check();
    if (current!=null) {
      if (current.id!==record.id || !await verify(current))
        throw Error("The stored original could not be verified. Download the original file before discarding this import.");
      check();
      item.stored=true;
      item.storedOwner=owner;
      // An identical record is safe to register, not safe to delete: its
      // original writer is uncertain.
      item.retainOnRollback=true;
      item.insertUnverified=false;
      return;
    }
  }
  check();
  item.insertUnverified=true;
  await Materials.add(record);
  item.stored=true;
  item.storedOwner=owner;
  item.insertUnverified=false;
}
async function registerUpload(item,owner,{retainExtractionFailure=false}={}) {
  const {file,meta}=item, id=meta.id;
  item.check?.();
  requireUploadCatalog(owner,meta.folder);
  // Never treat a pre-existing ID as a document owned by this upload.
  if (owner.files.some(f=>f.id===id)) throw Error("Document ID already exists. Choose the file again.");
  const ext="."+file.name.split(".").at(-1).toLowerCase();
  if (!accepts.split(",").includes(ext)) throw Error("Unsupported file: "+file.name+
    ". Choose a PDF, modern Office file, text, code or image.");
  if (typeof file.size==="number" && file.size>MAX_UPLOAD_BYTES)
    throw Error(file.name+" exceeds the 16 MB per-file limit ("+(file.size/1048576).toFixed(1)+" MB). Split or compress the file and retry.");
  if (item.units===null) {
    try {
      item.units=[".pdf",".jpg",".jpeg",".gif",".webp",".png",".bmp"].includes(ext)
        ? [] : await Materials.read(file,ask,progress);
    } catch(error) {
      item.check?.();
      requireUploadCatalog(owner,meta.folder);
      if (!retainExtractionFailure) throw error;
      item.units=[];
      item.extractionFailed=true;
    }
  }
  item.check?.();
  requireUploadCatalog(owner,meta.folder);
  const check=()=>{item.check?.();requireUploadCatalog(owner,meta.folder);};
  const verify=async current=>current?.id===id &&
    JSON.stringify(current.units)===JSON.stringify(item.units) &&
    await sameUploadBytes(current.blob,file,check);
  if (item.stored && item.storedOwner!==owner) {
    const current=await Materials.get(id);
    check();
    if (!await verify(current))
      throw Error("The stored upload could not be verified. Download the original file before discarding this queue.");
    check();
    item.storedOwner=owner;
  }
  if (!item.stored) {
    const status = item.extractionFailed ? "Failed" : item.units.length ? "Ready" : "Uploaded";
    await recoverImportInsert(item,owner,{id,blob:file,units:item.units,status},verify,check);
    sourceStatuses.set(id, status);
  }
  // Navigation after insert pauses registration. Retain the exact stored
  // candidate for explicit retry; never remove it just because a visit ended.
  item.check?.();
  try {
    requireUploadCatalog(owner,meta.folder);
    if (owner.files.some(f=>f.id===id)) throw Error("Document ID already exists.");
    owner.files.push(meta);
    try {catalogSave();}
    catch(error) {
      const index=owner.files.indexOf(meta);
      if(index!==-1) owner.files.splice(index,1);
      throw error;
    }
    const status = item.extractionFailed ? "Failed" : item.units.length ? "Ready" : "Uploaded";
    queueCloudPush("document","doc/"+id,JSON.stringify({id,units:item.units,status}),{immediate:true,fileName:file.name,fileSize:file.size});
  } catch(error) {
    // Only remove our own newly inserted, unregistered record. If cleanup
    // fails, keep the ID and stored flag so a retry registers that same blob.
    if (!item.retainOnRollback && canRollbackImport(owner,"document",id)) {
      try {
        await Materials.remove(id,()=>guardImportRollback(owner,"document",id));
        item.stored=false;
      } catch(cleanupError) {
        throw Error("Could not register "+file.name+"; rollback also failed. Retry to register the same stored document. "+
          errorText(error)+" ("+errorText(cleanupError)+")");
      }
    }
    throw Error("Could not register "+file.name+". Retry this upload. "+errorText(error));
  }
}
async function resumeUploads(batch=pendingUpload) {
  if (busy || !batch || batch!==pendingUpload || catalogRestoreError ||
      workspaceRecoveryActive() || catalogWriteConflict) return;
  const owner=catalog,workspace=state,scope=sessionKey;
  const hash=typeof location==="undefined"?null:location.hash;
  const owns=()=>pendingUpload===batch && catalog===owner && state===workspace &&
    sessionKey===scope && !catalogRestoreError && !workspaceRecoveryActive() &&
    (typeof location==="undefined" || location.hash===hash);
  const check=()=>{
    if (!owns()) throw Error("Upload paused. Retry the original destination from Unsaved changes.");
    requireUploadCatalog(owner,batch.folder);
  };
  return run("Saving your documents…",async()=>{
    check();
    let failedDocuments=0;
    while (batch.queue.length) {
      const item=batch.queue[0];
      item.check=check;
      try {await registerUpload(item,owner,{retainExtractionFailure:true});}
      finally {delete item.check;}
      // Registration succeeded; never retry a completed document.
      if(item.extractionFailed) failedDocuments++;
      batch.queue.shift();
      check();
      progress("Saving documents · "+batch.queue.length+" remaining");
    }
    pendingUpload=null;
    listing="documents";
    filterFolder=batch.folder;
    toast(failedDocuments ? "Documents saved. "+failedDocuments+" could not be read; open Documents to retry extraction." : "Documents added.");
  },{operationGuard:owns}).finally(()=>{
    if (pendingUpload===batch && !batch.queue.length) pendingUpload=null;
    updateSaved();
    refreshWriteRecovery();
  });
}
async function addFiles(files, folder) {
  if (busy || catalogRestoreError || workspaceRecoveryActive()) return;
  if (pendingUpload?.queue.length) {
    toast("Finish or discard the original unfinished upload queue before selecting more files.");
    return;
  }
  const queue=uploadQueue(files,folder);
  if (!queue.length) return;
  const destination=catalog.folders.find(f=>f.id===folder)||catalog.packs.find(p=>p.id===folder);
  pendingUpload={queue,folder,destination:destination?.name||destination?.subject||"Separate library documents"};
  updateSaved();
  return resumeUploads();
}
function discardUploads() {
  if (busy || !pendingUpload) return false;
  // Some stored but unregistered blobs may exist. Do not delete durable
  // data on discard: only forget this page's retry queue.
  pendingUpload=null;
  retry=null;
  updateSaved();
  return true;
}

function groupForm(folder = null) {
  return '<form id="folder-form" class="compact-form" data-folder-id="' + esc(folder?.id || '') + '"><label for="folder-name">Subject name</label><input id="folder-name" maxlength="100" required placeholder="e.g. Statistics for Data Science" value="' + esc(folder?.name || '') + '"><button class="btn primary">' + (folder ? 'Save name' : 'Create subject folder') + '</button></form>';
}

function docCard(f) {
  const ext = f.name.split(".").at(-1).toUpperCase();
  return '<article class="doc-card"><button class="doc-open" data-library="document" data-id="' + esc(f.id) +
    '"><span class="doc-format">' + icon("files") + ' ' + esc(ext) + '</span><strong>' + esc(f.name) +
    '</strong><span class="doc-meta">' + esc(f.role) +
    '</span></button><label class="organise">Folder <select class="sel" data-move="' + esc(f.id) + '">' +
    folderOptions(f.folder) + '</select></label></article>';
}

function renderCollection() {
  const filtered = catalog.files.filter(f => (!filterFolder || f.folder === filterFolder) && f.name.toLowerCase()
    .includes(search.toLowerCase()));
  if (listing === "folders") return (catalog.folders.length ? '<div class="doc-grid">' + catalog.folders.map(f =>
      '<button class="folder-card" data-library="folder" data-id="' + esc(f.id) + '">' + icon("folder") +
      '<strong>' + esc(f.name) + '</strong><span>' + catalog.files.filter(d => d.folder === f.id).length +
      ' documents</span></button>').join("") + '</div>' :
    '<p class="empty">Create a folder to study related documents together.</p>');
  return (filtered.length ? '<div class="doc-grid">' + filtered.map(docCard).join("") + '</div>' :
    '<p class="empty">' + esc(catalog.files.length ? "No documents match this view." :
      "Your uploaded documents will appear here.") + '</p>');
}

// Subject folders are the primary entry points. Route the built-in subject
// to its existing pack namespace so prior answers and history remain intact.
function renderSubjectFolders() {
  const folders=catalog.folders.filter(f=>f.id!==sdsFolderId);
  const seen = new Set(folders.map(f => subjectKey(f.name)));
  const packs = [];
  for (const pack of catalog.packs) {
    const key = subjectKey(packSubject(pack));
    if (key && !seen.has(key)) {
      seen.add(key);
      packs.push(pack);
    }
  }
  const cards=folders.map(f=>
    '<button class="folder-card subject-card" data-library="folder" data-id="'+esc(f.id)+'">'+icon("folder")+
    '<strong>'+esc(f.name)+'</strong><span>'+catalog.files.filter(d=>d.folder===f.id).length+' documents</span></button>'
  ).join("")+packs.map(p=>'<button class="folder-card subject-card" data-library="pack" data-id="'+esc(p.id)+'">'+icon("folder")+'<strong>'+esc(packSubject(p))+'</strong><span>Imported subject workspace</span></button>').join("");
  return cards?'<div class="doc-grid" aria-label="Subject folders">'+cards+'</div>':
    '<div class="empty empty-library"><p>Create your first subject folder or import a study pack to begin learning.</p><div class="actions">'+
    localButton("newfolder","Create Subject Folder","primary")+
    (!catalog.folders.some(f=>f.id===sdsFolderId)?localButton("load-sds-demo","Load SDS600 demo course","alt"):"")+
    '</div></div>';
}
function renderLegacyArchive() {
  const folder=catalog.folders.find(f=>f.id===sdsFolderId);
  return folder?'<section class="shelf" aria-label="Legacy course recovery"><div class="shelf-title"><h2>Previous study archive</h2></div><div class="doc-grid"><button class="folder-card subject-card" data-library="folder" data-id="'+esc(folder.id)+'">'+icon("folder")+'<strong>'+esc(folder.name)+'</strong><span>Archived courses · '+catalog.files.filter(d=>d.folder===folder.id).length+' documents</span></button></div></section>':
    '<details class="panel"><summary>Recover a previous built-in course</summary><p class="caption">Only use this if you want the previous statistics course or its saved work. Existing records are not deleted when the archive is hidden.</p>'+localButton("open-legacy-archive","Open previous study archive")+'</details>';
}
function activateLegacyArchive() {
  if(catalogRestoreError)throw Error("Library restoration is required before saving.");
  if(catalog.folders.some(f=>f.id===sdsFolderId))return;
  const folder={id:sdsFolderId,name:"SDS600 · Statistics for Data Science"};
  catalog.folders.push(folder);
  try{catalogSave();}
  catch(error){
    catalog.folders=catalog.folders.filter(f=>f!==folder);
    throw error;
  }
}
function renderLibrary() {
  const hasSubjects = catalog.folders.some(f=>f.id!==sdsFolderId) || catalog.packs.length>0;
  return '<div class="library-page"><div class="library-intro"><h1>My Learning Library</h1><p>Choose a subject to open its lessons, documents, assessments and results in one workspace.</p></div>'+
    '<section class="upload-zone" id="drop"><span class="upload-symbol">'+icon("upload")+'</span><h2>Add learning materials</h2><p>Choose the subject folder for your documents.</p><div class="upload-target"><label for="destination">Add to</label><select class="sel" id="destination">'+
    folderOptions(filterFolder, "Choose a subject folder or keep separate")+'</select></div><label class="btn primary upload-label">'+icon("upload")+'Choose files<input id="library-upload" class="sr" type="file" multiple accept="'+accepts+'"></label><span class="file-help">PDF, Word, PowerPoint, Excel, images, text and code · max 16 MB per file</span>'+
    localButton("paste","Paste text","linkbtn")+'</section>'+
    '<section class="shelf"><div class="shelf-title"><h2>Your subject folders</h2>'+(hasSubjects?localButton("newfolder","New subject folder","primary"):"")+'</div>'+renderSubjectFolders()+'</section>'+renderLegacyArchive()+
    '<section class="shelf"><details><summary>Manage documents and imported study packs</summary><div class="shelf-title"><h2>All documents</h2><input id="search-library" aria-label="Search documents" type="search" placeholder="Search documents" value="'+esc(search)+'"></div>'+
    '<div id="collection">'+renderCollection()+'</div><div class="actions"><label class="btn alt upload-label">Import study pack<input class="sr" id="import-pack" type="file" accept=".json"></label></div></details></section></div>';
}

function sdsFolderNav() {
  if (room?.kind !== "pack" || (!isSDSRoom(room.id) && room.id!=="regression")) return "";
  const link=(id,label)=>localButton("pack",label,room.id===id?"primary":"alt",'data-id="'+id+'"');
  const importedVersions = catalog.packs.filter(p => /sds\s*600/i.test(packSubject(p)) || /sds600/i.test(p.id));
  return '<section class="panel" aria-label="SDS600 study folder"><div class="section-label">SDS600 · Study folder</div><div class="actions">'+
    link("sds600-training","Lessons & training")+link("sds600-mode-mcq","MCQ quick revision")+
    '</div><details><summary>Previous assessments & saved answers</summary><div class="actions">'+
    link("sds600-v2","Previous revision v2")+link("sds600","Original v1")+
    link("sds600-mode-math","Previous mathematics mode")+link("sds600-mode-python","Previous Python mode")+link("regression","Linear regression sample (archive)")+
    importedVersions.map(p=>localButton("pack",p.name || packSubject(p),"alt",'data-id="'+esc(p.id)+'"')).join("")+
    '</div><p class="caption">Archived rooms retain their original questions, answers and results.</p></details></section>';
}
function previousPackVersions() {
  if (!room || room.kind === "doc") return "";
  const current = catalog.packs.find(p => p.id === room.id);
  const key = subjectKey(current ? packSubject(current) : scopeTitle());
  if (!key) return "";
  const versions = catalog.packs.filter(p => p.id !== current?.id && subjectKey(packSubject(p)) === key);
  if (!versions.length) return "";
  return '<details class="panel"><summary>Previous course versions</summary><div class="actions">' +
    versions.map(p => localButton("pack", p.name || packSubject(p), "alt", 'data-id="' + esc(p.id) + '"')).join("") +
    '</div></details>';
}
function roomNavigation() {
  const folder = editableFolder();
  return '<div class="room-head">' + localButton("home", "Library", "linkbtn", "", "back") + '<h1>' + esc(
    scopeTitle()) + '</h1>' + (folder ? localButton("renamefolder", "Rename folder", "linkbtn", 'data-id="' + esc(folder.id) + '"') : '') + '</div>' + sdsFolderNav() + previousPackVersions() + '<nav aria-label="Workspace tabs" class="room-tabs">' + [
    ["overview", "Overview"],
    ["chat", "Chat"],
    ["documents", "Documents"],
    ["roadmap", "Roadmap"],
    ["teach", "Teach"],
    ["assessments", "Assessments"],
    ["results", "Results"],
    ["mock-exams", "Mock Exams"],
    ["revision", "Revision"]
  ].map(([id, name]) => '<button data-library="tab" data-id="' + id + '" ' +
    ((tab === id || (id === "assessments" && tab === "assessment")) ? 'aria-current="page"' : "") + '>' +
    esc(name) + '</button>').join("") + '</nav>';
}

function renderOverview() {
  const files = visibleFiles(),progress=courseProgress(),rec=state.plan?recommendedLesson(state,currentHistory()):-1,off=isOff();
  const savedL=state.plan?(off?state.plan.lessons.length:Object.keys(state.lessons||{}).filter(k=>/^lesson-\d+$/.test(k)&&state.lessons[k]?.sections?.length).length):0;
  const savedT=state.plan?(off?savedL+availableMocks(state.plan).length:Object.keys(state.tests||{}).length):0;
  const summary='<div class="tally">'+files.length+'<small> documents</small></div>'+
    (state.plan?progressSummary(progress.lessons,"Lesson")+progressSummary(progress.mocks,"Mock exam")+
      (rec>=0&&rec<state.plan.lessons.length?'<p class="caption">Recommended next: Lesson '+(rec+1)+' · '+esc(state.plan.lessons[rec].title)+'</p>':""):"")+
    '<div class="metas">'+modeTag(true)+'<span class="caption">'+savedL+' lesson(s), '+savedT+' assessment(s) offline</span>'+
    (!off?modeTag(false)+'<span class="caption">Generation, chat &amp; written marks</span>':"")+'</div>';
  const next = state.plan ? localButton("tab", "Continue studying", "primary", 'data-id="teach"', "arrow") :
    localButton("tab", "Generate Study Roadmap", "primary", 'data-id="roadmap"', "map");
  return '<div class="library-page"><div class="library-intro"><p class="section-label">Subject workspace</p><h2>' +
    esc(scopeTitle()) + '</h2><p>' + (state.plan ? 'Your lessons, assessments, documents, and results stay together here.' :
      'Add course materials, then build a roadmap for this subject.') + '</p><div class="actions">' + next +
      localButton("tab", "Open documents", "alt", 'data-id="documents"', "files") +
      (pack||savedL>0 ? localButton("export-pack", "Export study pack") : "") + '</div></div>' +
    panel("Workspace overview", summary + (state.plan ? '<p class="caption">' + esc(state.plan.format || "Study roadmap ready") + '</p>' :
      '<p class="caption">No roadmap has been saved for this subject yet.</p>')) + '</div>';
}

function documentRow(f, i) {
  const st = sourceStatuses.get(f.id) || "Checking…";
  const showExtract = st === "Failed" || st === "Uploaded";
  return '<div class="fileline doc-row"><button type="button" class="linkbtn filename" data-library="select-doc" data-index="' + i + '">' +
    icon("files") + ' ' + esc(f.name) + '</button>' +
    '<span class="tag doc-status" role="status" data-doc-status="' + esc(f.id) + '" data-status="' + esc(st.toLowerCase()) + '">' + esc(st) + '</span>' +
    '<button type="button" class="btn alt" data-library="extract-doc" data-id="' + esc(f.id) + '" data-extract-id="' + esc(f.id) + '"' + (showExtract ? '' : ' hidden') + '>' +
    (st === "Failed" ? "Retry extraction" : "Read document text") + '</button>' +
    '<select class="sel" aria-label="Role for ' + esc(f.name) + '" data-file="' + esc(f.id) + '">' +
    roles.map(r => '<option' + (f.role === r ? " selected" : "") + '>' + esc(r) + '</option>').join("") + '</select>' +
    memoSelect(f) +
    '<label class="caption">Folder <select class="sel" aria-label="Folder for ' + esc(f.name) + '" data-move="' + esc(f.id) + '">' +
    folderOptions(f.folder) + '</select></label></div>';
}
function renderDocuments() {
  const folderId = workspaceFolderId(), fs = visibleFiles();
  let upload = "";
  if (folderId) {
    const sds = room.kind === "pack" && isSDSRoom(room.id);
    upload = '<section class="panel"><h2>Subject documents</h2><p>Add, classify, link memoranda, or move files. Text, code &amp; Office extract offline; PDFs &amp; images use online/live AI.</p><label class="btn primary upload-label">' +
      icon("upload") + 'Add documents<input id="' + (sds ? 'sds-upload' : 'folder-upload') + '" class="sr" type="file" multiple accept="' + accepts + '"></label>' +
      (fs.length ? '<div class="files" aria-label="Uploaded documents">' + fs.map(documentRow).join("") + '</div>' : '') + '</section>';
  }
  return upload + readerPanel();
}

function prepChapters() {
  const out=[],seen=new Set();
  (state.plan?.lessons||[]).forEach((l,i)=>{const n=(l.chapter||l.title||"").trim();if(n&&!seen.has(n)){seen.add(n);out.push({n,i});}});
  return out;
}
const weakSig=w=>JSON.stringify(w.weakTopics.map(x=>[x.topic,x.earned,x.max]));
const weakSummary=w=>w.weakTopics.map(x=>({topic:x.topic,earned:x.earned,max:x.max,missed:x.missed.slice(0,3).map(m=>({prompt:m.prompt,feedback:m.feedback}))}));
function renderMockExams() {
  if (!state.plan) return hero("Mock Exams","Prepare for an exam")+panel("Start with a roadmap",'<p>Add materials and generate a roadmap before opening a mock exam.</p>'+localButton("tab","Open roadmap","primary",'data-id="roadmap"',"map"));
  const mocks=availableMocks(state.plan);
  if (!mocks.length) return hero("Mock Exams","No mock exams yet")+panel("Course materials",'<p>Generate a roadmap from this subject’s documents to see mock exams here.</p>'+localButton("tab","Open roadmap","primary",'data-id="roadmap"',"map"));
  const progress=courseProgress(),live=!isOff(),dt=state.goal?.examDate||state.plan.goal?.examDate||"",ps=paperFiles(state.files),wk=weakTopicsFromResults(),chs=prepChapters();
  const lead=[state.plan.format,dt&&"Exam: "+dt,ps.length&&ps.length+" paper(s)"].filter(Boolean).join(" · ")||"Choose an exam for this course.";
  const prep=live?panel("Examination preparation",
    '<div class="metas">'+modeTag(false)+'<span class="caption">Custom exams match your format; saved papers below work offline.</span></div>'+
    (chs.length?'<div class="actions"><label class="formlabel">Chapter <select id="prep-chapter" class="sel">'+chs.map(c=>'<option value="'+c.i+'">'+esc(c.n)+'</option>').join("")+'</select></label>'+localButton("prep-go","Chapter test","alt",'data-mode="chapter_test"')+'</div>':"")+
    '<div class="actions">'+["quick_mcq","practical","mixed_topic","difficult","weak_topic"].map(m=>localButton("prep-go",prepModes[m]+(m==="weak_topic"&&wk.weakTopics.length?" ("+wk.weakTopics.length+")":""),"alt",'data-mode="'+m+'"'+(m==="weak_topic"&&!wk.weakTopics.length?" disabled":""))).join("")+'</div>'+
    '<div class="actions"><label class="formlabel">Duration <select id="prep-mins" class="sel">'+[30,45,60,90,120].map(m=>'<option value="'+m+'"'+(m===60?" selected":"")+'>'+m+' min</option>').join("")+'</select></label>'+localButton("prep-go","Timed mock examination","primary",'data-mode="timed_mock"')+'</div>'+
    (wk.weakTopics.length?"":'<p class="caption">Weak-topic revision unlocks once marked results show deductions.</p>')):
    panel("Examination preparation",'<p class="caption">Custom exam generation requires live AI. Saved and bundled papers below work offline, including timed mode.</p>');
  return hero("Mock Exams",state.plan.subject||scopeTitle(),lead)+prep+panel("Available exams",progressSummary(progress.mocks,"Mock exam")+mockExamCards(state,progress));
}
async function generateExamPrep(mode,opts={}) {
  if (busy||catalogRestoreError||workspaceRecoveryActive()||!state.plan||!Object.hasOwn(prepModes,mode)) return;
  if (isOff()) throw Error("Custom exam-prep generation requires live AI. Open a saved or bundled paper offline.");
  const wk=weakTopicsFromResults();
  if (mode==="weak_topic"&&!wk.weakTopics.length) throw Error("No weak topics from marked results yet. Complete and mark an assessment first.");
  const ls=state.plan.lessons,ci=mode==="chapter_test"&&Number.isInteger(opts.chapterIndex)&&opts.chapterIndex>=0&&opts.chapterIndex<ls.length?opts.chapterIndex:Math.min(state.current,Math.max(0,ls.length-1));
  const ch=mode==="chapter_test"?(ls[ci]?.chapter||ls[ci]?.title||""):"",mins=mode==="timed_mock"?(validMins(opts.minutes)?opts.minutes:60):undefined;
  const sig=JSON.stringify([mode,ch,mins,weakSig(wk)]),course=state.plan;
  const req=ownedSourceRequest(()=>JSON.stringify([mode,ch,mins,weakSig(weakTopicsFromResults())])===sig);
  return run("Generating "+prepModes[mode].toLowerCase()+"…",async()=>{
    req.check();
    const ctx=await contextFor(mode==="chapter_test"?ci:state.current);req.check();
    const papers=paperFiles(state.files).map(f=>({id:f.id,name:f.name})),dt=state.goal?.examDate||course.goal?.examDate||"";
    const payload={...ctx,papers,prepMode:mode,lesson:mode==="chapter_test"?{chapter:ch,lessons:ls.filter(l=>(l.chapter||l.title)===ch)}:"Full course",
      ...(dt?{examDate:dt}:{}),...(state.notes||course.scope?{examPointers:state.notes||course.scope}:{}),
      ...(wk.weakTopics.length?{weakTopics:weakSummary(wk)}:{}),...(mins?{timeLimitMinutes:mins}:{})};
    const {raw,valid}=await askAssessment(mode==="timed_mock"||mode==="mixed_topic"?"mock":"test",payload,req.check,
      mode==="quick_mcq"?v=>{if(leaves(v).some(p=>!choiceTypes.includes(p.type)))invalidTutorResponse("Quick MCQ revision must use only single or multi MCQs");}:null);
    req.check();
    if (!Array.isArray(course.mocks)) course.mocks=availableMocks(course).slice();
    const idx=course.mocks.length,k=mockExamKey(idx);
    const fb=prepModes[mode]+(ch?": "+ch:mode==="weak_topic"?": "+wk.weakTopics.slice(0,2).map(w=>w.topic).join(", "):"");
    const test=normalizeTest(raw,course.id+"/"+k,valid.title||fb);
    test.prepMode=mode;
    if (valid.timeLimitMinutes||mins) test.timeLimitMinutes=valid.timeLimitMinutes||mins;
    course.mocks.push({title:test.title,prepMode:mode,...(test.timeLimitMinutes?{timeLimitMinutes:test.timeLimitMinutes}:{})});
    state.tests[k]=test;state.current=course.lessons.length;state.mockIndex=idx;
    restoreDraft(test);
    if (test.timeLimitMinutes) setExamTimer(test.id,test.timeLimitMinutes,"start");
    change("test");
  },{operationGuard:req.owns});
}
async function generateRevisionGuide(force=false) {
  if (busy||catalogRestoreError||workspaceRecoveryActive()||!state.plan) return;
  if (isOff()) throw Error("Generating new explanations requires live AI. Review saved lessons and feedback offline.");
  const rev=weakTopicsFromResults();
  if (!rev.weakTopics.length) throw Error("No weak topics from marked results yet.");
  const course=state.plan,sig=weakSig(rev);
  if (!force&&state.revisionGuide?.courseId===course.id&&state.revisionGuide.sig===sig&&state.revisionGuide.sections?.length) {
    toast("Revision explanations are already up to date for these weak topics.");
    return;
  }
  const req=ownedSourceRequest(()=>weakSig(weakTopicsFromResults())===sig);
  return run("Building adaptive revision explanations…",async()=>{
    req.check();const ctx=await contextFor(state.current);req.check();
    const tps=rev.weakTopics.map(w=>w.topic);
    const p=validateTeachingResponse(await req.ask("lesson",{...ctx,revisionMode:true,weakTopics:weakSummary(rev),lesson:{title:"Adaptive revision: "+tps.slice(0,3).join(", "),topics:tps,refs:[]}}));
    req.check();
    state.revisionGuide={courseId:course.id,sig,topics:tps,sections:p.sections,time:Date.now()};
    save();render();
  },{operationGuard:req.owns});
}
function renderRevision() {
  const rev=weakTopicsFromResults(),live=Boolean(state.plan&&!isOff());
  const lessons=Object.entries(state.lessons||{}).filter(([k,l])=>/^lesson-\d+$/.test(k)&&l);
  const wRows=rev.weakTopics.map(w=>'<div class="road"><span class="number">'+w.earned+'/'+w.max+'</span><div><b>'+esc(w.topic)+'</b><p>Marked score: '+w.earned+' / '+w.max+' ('+w.missed.length+' missed)</p>'+w.missed.slice(0,2).map(m=>'<p class="caption">'+esc(m.title+' · Q'+m.label+': '+m.feedback)+'</p>'+(m.model?'<details><summary>Worked explanation</summary><p class="feedback">'+esc(m.model)+'</p></details>':"")).join("")+'</div></div>').join("");
  const wAct=rev.weakTopics.length?(live?'<div class="actions">'+modeTag(false)+localButton("rev-explain","Explain weak concepts & alternative examples","primary")+localButton("prep-go","Generate targeted practice","alt",'data-mode="weak_topic"')+'</div>':'<p class="caption">Review saved feedback offline; live AI is required for new explanations or practice.</p>'):"";
  const body=(!rev.evaluated?'<p class="caption">No evaluated marks yet. Complete and mark an assessment to identify weak topics.'+(rev.pending?' ('+rev.pending+' pending)':"")+'</p>':rev.weakTopics.length?wRows+wAct:'<p class="caption">All '+rev.evaluated+' evaluated part(s) earned full marks — no weak topics found.</p>')+(rev.priorities.length?simpleList(rev.priorities):"")+rev.worked.map(w=>'<p class="feedback"><b>Worked follow-up · '+esc(w.title)+'</b>\n'+esc(w.text)+'</p>').join("");
  const guide=state.revisionGuide?.courseId===state.plan?.id&&state.revisionGuide.sections?.length?panel("Weak-concept explanations & alternative worked examples",'<div class="prose">'+sections(state.revisionGuide,"rev-")+'</div>'):"";
  const reass=[...rev.weakAssessments.map(a=>'<div class="road"><span class="number">'+a.earned+'/'+a.reviewed+'</span><div><b>'+esc(a.title)+'</b><p>Reassess without overwriting prior attempts.</p></div>'+localButton("reassess","Reassess","alt",'data-k="'+esc(a.k)+'"')+'</div>'),
    ...availableMocks(state.plan).map((m,i)=>({m,i})).filter(x=>x.m.prepMode==="weak_topic").map(x=>'<div class="road"><span class="number">'+icon("list")+'</span><div><b>'+esc(x.m.title)+'</b><p>Targeted weak-topic practice</p></div>'+localButton("mock-paper","Open practice","alt",'data-index="'+x.i+'"')+'</div>')].join("");
  const rec=state.plan?recommendedLesson(state,currentHistory()):-1;
  const next=rec>=0?panel("Recommended next step",rec<state.plan.lessons.length?'<div class="actions"><span class="tag">Next lesson</span><b>Lesson '+(rec+1)+' · '+esc(state.plan.lessons[rec].title)+'</b>'+action("openrecommended","Continue to next lesson","primary","arrow")+'</div>':'<div class="actions"><span class="tag">Exam ready</span>'+localButton("tab","Open mock exams","primary",'data-id="mock-exams"')+'</div>'):"";
  const lRows=lessons.map(([k,l])=>{const i=+k.slice(7);return '<div class="road"><span class="number">'+String(i+1).padStart(2,"0")+'</span><div><b>'+esc(l.title)+'</b><div class="metas">'+modeTag(true)+'</div></div><button class="btn alt" data-action="openlesson" data-i="'+i+'">Review lesson</button></div>';}).join("");
  return hero("Revision","Adaptive revision","Driven strictly by your actual marked results in this subject.")+panel("Revision priorities",body)+guide+(reass?panel("Reassessment & targeted practice",reass):"")+next+(lRows?panel("Saved lessons",lRows):"")+localButton("tab","View results","alt",'data-id="results"',"chart");
}

function readerPanel() {
  const fs = visibleFiles();
  if (!fs.length) return panel(room.kind === "pack" ? "Study pack" : "Documents", room.kind === "pack" ?
    '<p class="caption">' + esc(state.plan?.format || "Offline study pack") + '</p><div class="actions">' +
    localButton("to-teach", "Open Teach", "primary") + localButton("export-pack", "Export study pack") +
    '</div>' + (state.plan?.memos || []).map(memoView).join("") :
    '<p class="caption">Add documents to this folder from your library.</p>');
  return '<section class="reader panel"><div class="reader-head"><h2>Source reader</h2>' + (fs.length > 1 ?
    '<select class="sel" aria-label="Select document to read" id="reader-file">' + fs.map((f, i) =>
      '<option value="' + i + '" ' + (i === readerIndex ? "selected" : "") + '>' + esc(f.name) + '</option>')
    .join("") + '</select>' : '') + '</div><div id="reader-content"></div></section>';
}

function paintReader() {
  const body = $("#reader-content");
  if (!body) return;
  const f = visibleFiles()[readerIndex];
  if (!f) return;
  if (!previewSource || f.id !== previewSource.id) {
    body.textContent = "Opening document…";
    return;
  }
  let media = "";
  if (previewUrl && f.name.toLowerCase().endsWith(".pdf")) media = '<object type="application/pdf" data="' + esc(
      previewUrl) + '" aria-label="Original PDF"><a href="' + esc(previewUrl) +
    '" target="_blank" rel="noopener">Open original PDF</a></object>';
  else if (previewUrl) media = '<img alt="' + esc(f.name) + '" src="' + esc(previewUrl) + '">';
  const chunks = previewSource.units || [];
  const transcript = chunks.length ? '<div class="excerpts">' + chunks.map(u => '<section><h3>' + esc(u.ref) +
    '</h3><p>' + esc(u.text) + '</p></section>').join("") + '</div>' : localButton("transcript",
    documentStatus(previewSource)==="Failed"?"Retry extraction":"Read document text", "alt");
  body.innerHTML = '<p class="reader-name">' + esc(f.name) + '</p><p class="caption" role="status">' + esc(documentStatus(previewSource)) + '</p>' + media + (media ?
    '<details><summary>Text transcript</summary>' + transcript + '</details>' : transcript);
}

const chatPrompts=["Explain this again","Make it easier","Give me another example","Explain this formula","Explain each line of this code","Give me harder questions","Test me on this chapter","Explain my mistakes","Continue to the next lesson"];
function chatContext() {
  const p=state.plan,ls=p?.lessons||[],cur=ls[state.current]||null,ni=p?nextLessonIndex(state,state.current):-1,nl=ni>=0&&ni<ls.length?ls[ni]:null,rev=weakTopicsFromResults();
  const results=currentResultEntries().map(([k,r])=>{
    const t=state.tests[k],rv=reviewedMarks(r,t);
    return {key:k,title:t.title,earned:r.earned,reviewed:rv,max:r.max,pending:r.max-rv,
      missed:(r.rows||[]).map((row,i)=>({row,p:leaves(t)[i]})).filter(x=>x.p&&x.row.earned!==null&&x.row.earned<x.p.marks).slice(0,4).map(x=>({label:x.p.label,topic:x.row.topic||x.p.topic,earned:x.row.earned,max:x.p.marks,feedback:x.row.feedback}))};
  });
  return {subject:p?.subject||scopeTitle(),documents:(state.files||[]).map(f=>({name:f.name,role:f.role})),
    ...(cur?{currentLesson:{index:state.current,number:state.current+1,title:cur.title,chapter:cur.chapter||"",difficulty:cur.difficulty||"",topics:cur.topics||[],refs:cur.refs||[],stage:lessonState(state.current)?.label||""}}:{}),
    ...(nl?{nextLesson:{index:ni,number:ni+1,title:nl.title}}:{}),...(ls.length?{roadmap:ls.map((l,i)=>({index:i,title:l.title,chapter:l.chapter||""}))}:{}),
    scope:{pointers:state.notes||p?.scope||"",format:p?.format||"",goal:state.goal||p?.goal||null},
    results,weaknesses:rev.weakTopics.map(w=>({topic:w.topic,earned:w.earned,max:w.max})),preferences:state.preferences||[]};
}
function chatFallbackActions(q) {
  if (!state.plan) return [];
  const s=String(q||"").toLowerCase(),a=[],ls=state.plan.lessons||[],ni=nextLessonIndex(state,state.current);
  if (/next lesson|continue/.test(s)) a.push(ni<ls.length?{type:"next_lesson",label:"Continue to Lesson "+(ni+1)}:{type:"open_mock",label:"Open Mock Exams"});
  if (/test me|quiz|chapter|assess/.test(s)) a.push({type:"start_assessment",label:"Start Lesson Assessment"});
  if (/harder/.test(s)) a.push({type:"exam_prep",mode:"difficult",label:"Difficult-question practice"});
  if (/mistake|weak|result|wrong/.test(s)) a.push({type:"open_revision",label:"Open Adaptive Revision"});
  return a.slice(0,3);
}
const chatActBtn=a=>localButton("chat-act",a.label,"alt",'data-type="'+esc(a.type)+'"'+(a.lessonIndex!==undefined?' data-index="'+a.lessonIndex+'"':"")+(a.mode?' data-mode="'+esc(a.mode)+'"':""));
function renderChat() {
  const cur=state.plan?.lessons?.[state.current],rev=weakTopicsFromResults();
  const ctx=[scopeTitle(),cur&&"Lesson "+(state.current+1)+": "+cur.title,rev.weakTopics.length&&rev.weakTopics.length+" weak topic(s)"].filter(Boolean);
  const history=state.chats.map((c,i)=>'<article class="bubble"><b>'+esc(c.who)+'</b><div class="submission">'+esc(c.text)+'</div>'+(c.sections?.length?'<div class="prose">'+sections({sections:c.sections},"c"+i+"-")+'</div>':"")+(c.actions?.length?'<div class="actions">'+c.actions.map(chatActBtn).join("")+'</div>':"")+'</article>').join("");
  return '<div class="room-columns"><section class="chat-panel panel"><h2>Personal tutor chat</h2><div class="metas" data-chat-context>'+modeTag(false)+ctx.map(t=>'<span class="tag">'+esc(t)+'</span>').join("")+'</div><div class="chat-scroll"><div class="opening"><span class="chat-symbol">'+icon("chat")+'</span><h3>Ask your '+esc(scopeTitle())+' tutor</h3><div class="suggestions">'+chatPrompts.map(t=>localButton("suggest",t,"alt",'data-prompt="'+esc(t)+'"')).join("")+'</div></div>'+history+'</div><form id="chat-form"><label class="sr" for="chat-input">Ask your tutor</label><textarea id="chat-input" rows="2" maxlength="5000" placeholder="Ask about this lesson, formula, code, mistakes, or exam prep…">'+esc(state.chatDraft||"")+'</textarea><button class="btn primary" aria-label="Send message">'+icon("send")+'</button></form><small class="caption">Live AI replies need connection. History &amp; source reading work offline.</small></section>'+readerPanel()+'</div>';
}
async function sendChat() {
  if (busy) return;
  const value=state.chatDraft||"";
  if (!value.trim()) return;
  const thread=state.chats.slice(-8).map(c=>({speaker:c.who,text:c.text.slice(0,3000)}));
  const last=state.chats.at(-1),msg=last?.who==="You"&&last.text===value?last.id:uid();
  const req=ownedSourceRequest(()=>state.chatDraft===value);
  return run("Reading your question…",async()=>{
    req.check();message("You",value,msg);
    const cur=state.plan?.lessons?.[state.current],q=[value,cur?.title,...(cur?.topics||[])].filter(Boolean).join(" ");
    const order=room.kind==="pack"&&state.plan?.lessons?[...(cur?[cur]:[]),...state.plan.lessons.filter(l=>l!==cur)]:[];
    const sources=room.kind==="pack"?order.map(l=>l.title+"\n"+(l.sections||[]).map(s=>[s.text,s.code].filter(Boolean).join("\n")).join("\n")).join("\n").slice(0,24000):await sourceBundle(req,{query:q});
    req.check();
    if (!sources) throw Error("Add at least one document to this folder first.");
    const r=await req.ask("chat",{question:value,conversation:thread,sources,title:scopeTitle(),...chatContext()});
    if (typeof r.answer!=="string"||!r.answer.trim()) throw Error("The tutor returned no answer. Retry your question.");
    message("Tutor",r.answer,msg+"-reply",{sections:r.sections,actions:r.actions?.length?r.actions:chatFallbackActions(value)});
    state.chatDraft="";save();
  },{operationGuard:req.owns});
}

function render() {
  if (catalogRestoreError) {
    const error=catalogRestoreError;
    const drawer=$("#drawer");
    if (drawer?.open) drawer.close();
    document.body.dataset.surface="catalog-recovery";
    $("#main").innerHTML=hero("Library recovery","My Learning Library",
      "Your saved library could not be restored. Folio will not replace it with an empty library.")+
      panel("Your original record is protected",
        '<p role="alert">'+esc(error.message)+'</p><p>Retry restoration, or download the original record before seeking help. Do not clear browser data. Your separately stored documents, drafts and submissions have not been deleted.</p>'+
        '<div class="actions">'+localButton("retry-catalog","Retry library restoration","primary")+
        (error.raw!==null?localButton("export-unreadable-catalog","Download original record"):"")+'</div>')+'<div id="write-recovery"></div>';
    updateSaved();
    return;
  }
  if (workspaceRecoveryActive()) {
    const error=workspaceRestoreError;
    const drawer=$("#drawer");
    if (drawer?.open) drawer.close();
    document.body.dataset.surface="workspace-recovery";
    $("#main").innerHTML=hero("Workspace recovery",scopeTitle(),
      "This saved workspace could not be restored. Folio has stopped writing to its original record.")+
      panel("Your original record is protected",
        '<p role="alert">'+esc(error.message)+'</p><p>Retry restoration, or download the original record before seeking help. Your separately stored answers and submissions have not been deleted. Do not clear browser data.</p>'+
        '<div class="actions">'+localButton("retry-restore","Retry restoration","primary")+
        (error.raw!==null?localButton("export-unreadable-workspace","Download original record"):"")+
        localButton("home","Return to library")+'</div>')+'<div id="write-recovery"></div>';
    updateSaved();
    return;
  }
  if (packLoad && !pack && packLoad.workspace===state && packLoad.scope===sessionKey) {
    const failed=packLoad.error!==null;
    document.body.dataset.surface=failed?"pack-recovery":"pack-loading";
    $("#main").innerHTML=hero("Study pack",scopeTitle(),
      failed?"The study pack could not be loaded. Your saved records have not been deleted.":"Loading your saved study pack…")+
      panel(failed?"Recover study pack":"Preparing your course",
        (failed?'<p role="alert">'+esc(packLoad.error)+'</p>':'<p role="status">Reading course content from this device.</p>')+
        '<div class="actions">'+(failed?localButton("retry-pack","Retry loading","primary"):"")+
        localButton("home","Return to library")+'</div>')+'<div id="write-recovery"></div>';
    updateSaved();
    return;
  }
  const status = (busy ? '<div class="busy" id="activity" role="status">' + esc(busy) + '</div>' : "") + (problem ?
    '<div class="error" role="alert">' + esc(problem) + (retry ?
      ' <button data-action="retry"><u>Retry</u></button>' : "") + '</div>' : "");
  document.body.dataset.surface = area === "library" ? "library" : tab;
  let body;
  if (!room) body = renderLibrary();
  else if (tab === "overview") body = renderOverview();
  else if (tab === "chat") body = renderChat();
  else if (tab === "documents") body = renderDocuments();
  else if (tab === "roadmap" || tab === "teach") body = renderTeaching();
  else if (tab === "results") body = historyView();
  else if (["assessment", "assessments"].includes(tab)) body = assessmentView();
  else if (tab === "mock-exams") body = renderMockExams();
  else if (tab === "revision") body = renderRevision();
  else body = renderOverview();
  $("#main").innerHTML = (room ? roomNavigation() : "") + status + '<div id="write-recovery"></div>' + body;
  $("#main").setAttribute?.("aria-busy", busy ? "true" : "false");
  if (busy) $("#main").querySelectorAll("button,input,select,textarea").forEach(el => el.disabled = true);
  updateProgress();
  paintExamTimer();
  updateSim();
  updateOutlier();
  updateSliders();
  updateSaved();
  paintReader();
  if (tab === "documents") paintDocumentStatuses();
}

let drawerOpener=null;
function openStudyDrawer(opener=document.activeElement){
  const drawer=$("#drawer");
  if(drawer.open)return;
  drawerOpener=opener;
  drawer.showModal();
}
function modal(title, inner) {
  $("#drawer-title").textContent = title;
  $("#transcript").innerHTML = inner;
  openStudyDrawer();
}

function roomsTab(next) {
  navigate(room.kind, room.id, next);
}
// Export actions are deliberately independent of restoration and never write
// or discard learner records. Handle them before the mutation gates.
function exportPendingRecovery(a,id) {
  switch(a) {
    case "download-pack-import":
      if (pendingPackImport) {
        const file=pendingPackImport.file;
        download(file.name||"Folio-study-pack.json",file,file.type||"application/json");
      }
      return true;
    case "download-queued-upload": {
      const item=pendingUpload?.queue.find(item=>item.meta.id===id);
      if (item) download(item.file.name,item.file,item.file.type||"application/octet-stream");
      return true;
    }
    case "export-unsaved-workspaces":
      download("Folio-unsaved-workspaces.json",workspaceWriteBackup(),"application/json");
      return true;
    case "export-unsaved-submissions":
      if (failedSubmissionWrites.size) download("Folio-unsaved-submissions.json",JSON.stringify([...failedSubmissionWrites.values()],null,2),"application/json");
      return true;
    case "export-catalog-conflict":
      if (catalogWriteConflict)
        download("Folio-conflicting-catalog.json",catalogWriteConflict.candidate,"application/json");
      return true;
    default: return false;
  }
}
function readSavedFlags() {
  try {
    const raw = localStorage.getItem(flagsStorageKey());
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}
function flagQuestionOptions(lessonId, selectedQuestion) {
  const test = state.tests?.[lessonId] || currentTest();
  if (!test || typeof leaves !== "function") return "";
  const items = leaves(test);
  if (!items.length) return "";
  return '<label class="formlabel" for="flag-question">Question (optional)<select id="flag-question" class="sel"><option value="">General / whole ' +
    esc(lessonId || "item") + '</option>' + items.map(p => '<option value="' + esc(p.key) + '"' + (p.key === selectedQuestion ? ' selected' : '') +
    '>Q' + esc(p.label) + ' · ' + esc(p.prompt.slice(0, 60)) + '</option>').join("") + '</select></label>';
}
function openFlagModal(el) {
  const surface = el.dataset.surface || tab || "workspace";
  const subjectId = workspaceFolderId() || room?.id || "";
  const lessonId = el.dataset.lesson || activeKey() || "";
  const questionId = el.dataset.question || "";
  const qField = flagQuestionOptions(lessonId, questionId) ||
    '<label class="formlabel" for="flag-question">Question ID (optional)<input id="flag-question" maxlength="120" value="' + esc(questionId) + '" placeholder="e.g. q1.p1"></label>';
  modal("Flag Issue",
    '<form id="flag-form" class="compact-form" data-surface="' + esc(surface) + '" data-subject="' + esc(subjectId) + '" data-lesson="' + esc(lessonId) + '">' +
    '<p class="caption">Report bad OCR, an inaccurate explanation, or unfair marking. Subject: <b>' + esc(scopeTitle()) + '</b>' + (lessonId ? ' · ' + esc(lessonId) : '') + '</p>' +
    qField +
    '<label class="formlabel" for="flag-note">What went wrong?</label>' +
    '<textarea id="flag-note" class="answer" rows="5" maxlength="4000" required placeholder="Describe the issue clearly…"></textarea>' +
    '<div class="actions"><button class="btn primary">Save report</button>' +
    localButton("copy-flag-report", "Copy bug report", "alt") + '</div></form>');
}
function buildFlagPayload() {
  const form = $("#flag-form");
  return {
    user_id: activeUser?.id || "local",
    subject_id: form?.dataset.subject || workspaceFolderId() || room?.id || "",
    lesson_id: form?.dataset.lesson || "",
    question_id: ($("#flag-question")?.value || "").trim(),
    note: ($("#flag-note")?.value || "").trim(),
    timestamp: new Date().toISOString()
  };
}
async function copyTextWithFallback(text, okMsg) {
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch {
    const tmp = document.createElement("textarea");
    tmp.value = text;
    tmp.style.cssText = "position:fixed;left:-10000px";
    document.body.append(tmp);
    tmp.select();
    try { copied = document.execCommand("copy"); } catch {}
    tmp.remove();
  }
  if (copied) { toast(okMsg); return true; }
  $("#transcript").insertAdjacentHTML("beforeend", '<textarea class="answer" rows="6" readonly aria-label="Structured bug report">' + esc(text) + '</textarea>');
  return false;
}
function renderAccountModal() {
  const host = getHostBridge();
  const user = activeUser || host?.getUser?.() || null;
  const ai = host?.getAiStatus?.() || null;
  const emailLine = user?.email ? esc(user.email) : user?.id ? esc(user.id) : "Signed out (offline study mode)";
  const aiLine = ai?.blocked ? '<p class="caption">' + esc(ai.message) + '</p>' :
    ai?.dailyLimit ? '<p class="caption">Daily AI requests: ' + ai.dailyUsed + ' / ' + ai.dailyLimit + '</p>' : "";
  return '<div class="acct-meta"><p><b>Signed in as</b></p><p id="account-email">' + emailLine + '</p>' + aiLine + '</div>' +
    '<div class="compact-form">' +
    (user ? localButton("change-password", "Change password", "alt") : (host ? localButton("sign-in", "Sign in", "primary") : "")) +
    localButton("export-all-data", "Export all data (JSON)", "alt") +
    (user && host ? localButton("sign-out", "Sign Out", "primary") : "") +
    '</div>';
}
async function exportAllUserData() {
  const pre = userPrefix(), roomPre = pre ? pre + "room." : "folio.room.";
  const workspaces = {}, drafts = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith(roomPre)) continue;
    const raw = localStorage.getItem(k);
    let parsed = raw;
    try { parsed = JSON.parse(raw); } catch {}
    if (k.includes("/draft/")) drafts[k] = parsed;
    else workspaces[k] = parsed;
  }
  let records = [];
  if (typeof Materials !== "undefined" && typeof Materials.getAll === "function") {
    try {
      const all = await Materials.getAll();
      records = (all || []).map(r => {
        if (!r || typeof r !== "object") return r;
        const { blob: _b, ...rest } = r;
        return rest;
      });
    } catch {}
  }
  const bundle = {
    schema: "folio-export-v1",
    exportedAt: new Date().toISOString(),
    user: activeUser ? { id: activeUser.id, email: activeUser.email } : { id: "local", email: "" },
    catalog: catalog || null,
    workspaces,
    drafts,
    flags: readSavedFlags(),
    records
  };
  download("folio-data-export.json", JSON.stringify(bundle, null, 2), "application/json");
  toast("Full Folio JSON backup downloaded.");
}
async function libraryAction(el) {
  const a = el.dataset.library,
    id = el.dataset.id;
  if (busy) return;
  if (a === "account") { modal("Account", renderAccountModal()); return; }
  if (a === "export-all-data") { await exportAllUserData(); return; }
  if (a === "change-password") { getHostBridge()?.openChangePassword?.(); return; }
  if (a === "sign-in") { getHostBridge()?.openSignIn?.(); return; }
  if (a === "sign-out") {
    $("#drawer")?.close();
    const host = getHostBridge();
    if (host?.signOut) await host.signOut();
    else setFolioUser(null);
    return;
  }
  if (exportPendingRecovery(a,id)) return;
  if (catalogRestoreError) {
    if (a==="retry-catalog") {
      restoreCatalog();
      syncLocation();
    } else if (a==="export-unreadable-catalog" && catalogRestoreError.raw!==null)
      download("Folio-original-library.txt",catalogRestoreError.raw);
    return;
  }
  if (workspaceRecoveryActive() && !["home","retry-restore","export-unreadable-workspace"].includes(a)) return;
  if (packLoad && !pack && packLoad.workspace===state && packLoad.scope===sessionKey &&
      !["home","retry-pack"].includes(a)) return;
  switch (a) {
    case "retry-pack-import":
      await resumePackImport();
      break;
    case "discard-pack-import":
      if (pendingPackImport && confirm("Discard only the unfinished pack import? Keep or download the original file first. Stored study packs and learner records will not be deleted.") && discardPackImport()) render();
      break;
    case "retry-uploads":
      await resumeUploads();
      break;
    case "discard-uploads":
      if (pendingUpload && confirm("Discard only the unfinished upload queue? Download or retain the original files first. Completed documents and any stored but unregistered data will not be deleted.") && discardUploads()) render();
      break;
    case "review-conflicting-submission":
      if (state.view==="test") await reviewConflictingSubmission();
      break;
    case "retry-frozen-submission":
      if (state.view==="test" && currentFailedSubmission() &&
          !submissionHistoryConflicts.has(currentFailedSubmission())) await submit();
      break;
    case "discard-frozen-submission":
      if (!savingAttempt && [...failedSubmissionWrites.values()].some(snapshot=>snapshot.id===id) &&
          confirm("Discard only this tab's unsaved frozen submission copy? Download it first. Any already committed submission and your current draft will not be deleted.") &&
          discardFailedSubmission(id)) render();
      break;
    case "retry-workspace-write":
      if (failedWorkspaceWrites.has(sessionKey)) {save();render();}
      break;
    case "reload-workspace-conflict":
      if (!savingAttempt && workspaceWriteConflicts.has(sessionKey) &&
          confirm("Reload the saved workspace and discard this tab's unsaved workspace metadata? Download unsaved data first. Unsaved answers remain available separately."))
        syncLocation({reloadConflict:true});
      break;
    case "reload-draft-conflict": {
      const t=currentTest();
      if (!savingAttempt && conflictingDraftParts(t).length &&
          confirm("Replace only the conflicting unsaved answers in this assessment with the saved answers? Download your unsaved data first. Other answers and submissions are unchanged.") &&
          reloadConflictingDraft(t)) {
        render();
        toast("Conflicting answers reloaded from storage.");
      }
      break;
    }
    case "recover-catalog-conflict":
      if (catalogWriteConflict && confirm("Reload the newer saved catalog? Download the conflicting catalog first if you need it. You may need to reapply the change or select the original file again.")) {
        recoverCatalogConflict();
        syncLocation();
      }
      break;
    case "retry-pack":
      if (packLoad?.error!==null && packLoad?.workspace===state && room?.kind==="pack") {
        packLoad=null;
        loadImportedPack(room.id);
      }
      break;
    case "retry-restore":
      if (workspaceRecoveryActive()) syncLocation({retryRestore:true});
      break;
    case "export-unreadable-workspace":
      if (workspaceRecoveryActive() && workspaceRestoreError.raw!==null)
        download("Folio-original-workspace.txt",workspaceRestoreError.raw);
      break;
    case "home":
      navigate("library");
      break;
    case "list":
      listing = id;
      filterFolder = "";
      render();
      break;
    case "all":
      filterFolder = "";
      render();
      break;
    case "newfolder":
      modal("New subject folder", groupForm());
      break;
    case "renamefolder": {
      const target = catalog.folders.find(f => f.id === id) || catalog.packs.find(p => p.id === id);
      if (target) modal("Rename subject folder", groupForm(target));
      break;
    }
    case "paste":
      modal("Paste study material",
        '<form class="compact-form" id="paste-form"><label for="paste-title">Document name</label><input id="paste-title" required maxlength="100"><label for="paste-body">Text</label><textarea id="paste-body" class="answer" rows="8" required></textarea><button class="btn primary">Save document</button></form>'
        );
      break;
    case "document":
      navigate("doc", id);
      break;
    case "open-legacy-archive":
    case "load-sds-demo":
      activateLegacyArchive();
      navigate("pack","sds600-training","teach");
      break;
    case "flag-issue":
      openFlagModal(el);
      break;
    case "copy-flag-report": {
      const report = buildFlagPayload();
      await copyTextWithFallback(JSON.stringify(report, null, 2), "Structured bug report copied.");
      break;
    }
    case "folder":
      if (id===sdsFolderId) navigate("pack","sds600-training","teach");
      else navigate("folder", id);
      break;
    case "pack":
      navigate("pack", id, "teach");
      break;
    case "tab":
      roomsTab(id);
      break;
    case "to-teach":
      roomsTab("teach");
      break;
    case "suggest": state.chatDraft=el.dataset.prompt||"";save();render();$("#chat-input")?.focus();break;
    case "chat-act": {
      const t=el.dataset.type,tabs={open_results:"results",open_revision:"revision",open_mock:"mock-exams",open_roadmap:"roadmap",open_documents:"documents"};
      if (t==="open_lesson") await openLesson(Number(el.dataset.index));
      else if (t==="next_lesson") {const n=state.plan?nextLessonIndex(state,state.current):-1;if(n>=0&&n<state.plan.lessons.length)await openLesson(n);else roomsTab("mock-exams");}
      else if (t==="start_assessment") await startAssessment();
      else if (tabs[t]) roomsTab(tabs[t]);
      else if (t==="exam_prep") {if(el.dataset.mode&&state.plan&&!isOff())await generateExamPrep(el.dataset.mode);else roomsTab("mock-exams");}
      break;
    }
    case "rev-explain": await generateRevisionGuide();break;
    case "prep-go": {
      const m=el.dataset.mode;
      await generateExamPrep(m,{chapterIndex:m==="chapter_test"&&$("#prep-chapter")?+$("#prep-chapter").value:undefined,minutes:m==="timed_mock"&&$("#prep-mins")?+$("#prep-mins").value:undefined});
      break;
    }
    case "reassess": {
      const k=el.dataset.k;if(!state.tests[k])break;
      const latest=currentHistory().filter(a=>a.k===k&&belongsToCurrentAssessment(state,a)).sort((a,b)=>compareAttemptOrder(b,a))[0];
      if (latest) await requestRetake(latest); else {setAssessmentKey(k);change("test");}
      break;
    }
    case "timer-toggle":
    case "timer-reset": {
      const b=$("#exam-timer");
      if (b) {setExamTimer(b.dataset.tid,+b.dataset.mins,a.slice(6));render();}
      break;
    }
    case "open-memo": {
      const idx = visibleFiles().findIndex(f => f.id === id);
      if (idx >= 0) { readerIndex = idx; roomsTab("documents"); }
      break;
    }
    case "select-doc": {
      const idx = Number(el.dataset.index), fs = visibleFiles();
      if (Number.isInteger(idx) && idx >= 0 && idx < fs.length) {
        readerIndex = idx;
        const sel = $("#reader-file");
        if (sel) sel.value = String(idx);
        await loadReader(fs[idx]);
      }
      break;
    }
    case "extract-doc": {
      const target = visibleFiles().find(x => x.id === id);
      if (!target) break;
      await run("Reading document text…", async () => {
        const token = readToken, request = sourceRequest();
        const record = await readableSource(target, request);
        request.check();
        if (readToken === token && visibleFiles()[readerIndex]?.id === target.id) previewSource = record;
      });
      break;
    }
    case "transcript":
      await run("Reading document text…", async () => {
        const f=visibleFiles()[readerIndex],token=readToken,request=sourceRequest();
        const record=await readableSource(f,request);
        request.check();
        if (readToken===token && visibleFiles()[readerIndex]?.id===f.id) previewSource=record;
      });
      break;
    default:
      await assessmentAction(a, el);
  }
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-library]");
  if (b && !b.disabled) libraryAction(b).catch(report);
});
document.addEventListener("input", e => {
  if (e.target.id === "search-library") {
    search = e.target.value;
    $("#collection").innerHTML = renderCollection();
  }
  if (e.target.id === "chat-input") {
    state.chatDraft = e.target.value;
    save();
  }
  if (e.target.id === "outlier") updateOutlier();
});
document.addEventListener("change", e => {
  const el = e.target;
  if (el.id === "library-upload") { const fs=Array.from(el.files||[]); el.value=""; addFiles(fs, $("#destination").value).catch(report); }
  if (el.id === "sds-upload") { const fs=Array.from(el.files||[]); el.value=""; addFiles(fs, sdsFolderId).catch(report); }
  if (el.id === "folder-upload") { const fs=Array.from(el.files||[]); el.value=""; addFiles(fs, workspaceFolderId()).catch(report); }
  if (el.dataset.move) {
    try {
      if (moveDocumentFolder(el.dataset.move, el.value)) {
        if (room) {
          state.files = visibleFiles();
          if (readerIndex >= state.files.length) readerIndex = Math.max(0, state.files.length - 1);
        }
        render();
        if (room && ["chat", "documents"].includes(tab)) {
          const selected = visibleFiles()[readerIndex];
          if (!selected) clearPreview();
          else if (!previewSource || previewSource.id !== selected.id) loadReader(selected);
          if (tab === "documents") loadDocumentStatuses();
        }
      }
    } catch (err) {
      const f = catalog.files.find(d => d.id === el.dataset.move);
      if (f) el.value = f.folder || "";
      report(err);
    }
  }
  if (el.id === "reader-file") {
    readerIndex = Number(el.value);
    loadReader(visibleFiles()[readerIndex]);
  }
  if (el.id === "import-pack") { const f=el.files?.[0]; el.value=""; if(f) importPack(f).catch(report); }
});
document.addEventListener("submit", e => {
  const f = e.target;
  if (!["chat-form", "folder-form", "paste-form", "flag-form"].includes(f.id)) return;
  e.preventDefault();
  if (f.id === "flag-form") {
    const payload = buildFlagPayload();
    if (!payload.note) { toast("Enter a short description of the issue first."); return; }
    const saved = readSavedFlags();
    saved.push(payload);
    try {
      const next = JSON.stringify(saved);
      localStorage.setItem(flagsStorageKey(), next);
      queueCloudPush("flags", "flags", next, { immediate: true });
    } catch {
      toast("Could not save locally. Use Copy bug report instead.");
      return;
    }
    const host = getHostBridge();
    if (activeUser?.id && typeof host?.saveIssueReport === "function") {
      void host.saveIssueReport({ ...payload, surface: f.dataset.surface || "" }).catch(() => {});
    }
    $("#drawer")?.close();
    toast("Issue report saved.");
    return;
  }
  if (f.id === "chat-form") {
    sendChat().catch(report);
    return;
  }
  if (f.id === "folder-form") {
    const name = $("#folder-name").value.trim();
    if (!name) return;
    const folderId = f.dataset.folderId;
    const duplicate = [...catalog.folders, ...catalog.packs].some(x => x.id !== folderId &&
      subjectKey(x.name || packSubject(x)) === subjectKey(name));
    if (duplicate) {
      toast("A subject folder with that name already exists.");
      return;
    }
    if (folderId) {
      const target = catalog.folders.find(x => x.id === folderId) || catalog.packs.find(x => x.id === folderId);
      if (!target) {
        toast("That subject folder could not be found.");
        return;
      }
      const prior = target.name;
      target.name = name;
      try {
        catalogSave();
      } catch (err) {
        target.name = prior;
        // The conflicting candidate is retained for export. Release the modal
        // so the learner can actually use the conflict recovery controls.
        if (catalogWriteConflict && $("#drawer")?.open) $("#drawer").close();
        report(err);
        return;
      }
      $("#drawer").close();
      syncLocation();
      toast("Subject folder renamed.");
      return;
    }
    let id = uid();
    while (catalog.folders.some(x => x.id === id) || catalog.packs.some(x => x.id === id)) id = uid();
    const folder = { id, name };
    catalog.folders.push(folder);
    try {
      catalogSave();
    } catch (err) {
      catalog.folders.pop();
      if (catalogWriteConflict && $("#drawer")?.open) $("#drawer").close();
      report(err);
      return;
    }
    $("#drawer").close();
    navigate("folder", id, "overview");
    toast("Subject folder created.");
    return;
  }
  const file = new File([$("#paste-body").value], $("#paste-title").value.trim() + ".txt", {
    type: "text/plain"
  });
  const dest = $("#destination").value;
  $("#drawer").close();
  addFiles([file], dest).catch(report);
});
document.addEventListener("drop", e => {
  if (e.target.closest("#drop")) {
    e.preventDefault();
    if (!busy) addFiles(e.dataTransfer.files, $("#destination").value).catch(report);
  }
});
document.addEventListener("dragover", e => {
  if (e.target.closest("#drop")) e.preventDefault();
});
icons.folder = "M3 6h7l2 2h9v12H3z";
icons.back = "M20 12H4 M10 6l-6 6 6 6";

function updateDocumentRole(fileId, nextRole) {
  const f = catalog.files.find(x => x.id === fileId);
  if (!f) return false;
  if (!roles.includes(nextRole)) throw Error("Choose a supported document role.");
  const priorRole = f.role, hadMemo = Object.hasOwn(f, "memoFor"), priorMemo = f.memoFor;
  const clearedMemos = [];
  f.role = nextRole;
  if (f.role !== ROLE.MARKING_MEMO) delete f.memoFor;
  for (const other of catalog.files) {
    if (other.memoFor === f.id && !memoTarget(other, f)) {
      clearedMemos.push([other, other.memoFor]);
      delete other.memoFor;
    }
  }
  try {
    catalogSave();
    return true;
  } catch (err) {
    f.role = priorRole;
    if (hadMemo) f.memoFor = priorMemo;
    else delete f.memoFor;
    for (const [other, memo] of clearedMemos) other.memoFor = memo;
    throw err;
  }
}
function moveDocumentFolder(fileId, nextFolder) {
  const f = catalog.files.find(x => x.id === fileId);
  if (!f) return false;
  const prior = f.folder, hadMemo = Object.hasOwn(f, "memoFor"), priorMemo = f.memoFor;
  const clearedMemos = [];
  f.folder = nextFolder;
  if (f.memoFor) {
    const target = catalog.files.find(t => t.id === f.memoFor);
    if (!target || !memoTarget(f, target)) delete f.memoFor;
  }
  for (const other of catalog.files) {
    if (other.memoFor === f.id && !memoTarget(other, f)) {
      clearedMemos.push([other, other.memoFor]);
      delete other.memoFor;
    }
  }
  try {
    catalogSave();
    return true;
  } catch (err) {
    f.folder = prior;
    if (hadMemo) f.memoFor = priorMemo;
    else delete f.memoFor;
    for (const [other, memo] of clearedMemos) other.memoFor = memo;
    throw err;
  }
}
function memoTarget(f,t) {
  return t.id!==f.id && t.folder===f.folder && paperRoles.includes(t.role);
}
function memoSelect(f) {
  if (f.role !== "Marking memorandum") return "";
  return '<label class="caption">Marking guide for <select class="sel" data-memo="' + esc(f.id) +
    '"><option value="">Select a test</option>' +
    state.files.filter(t => memoTarget(f,t))
    .map(t => '<option value="' + esc(t.id) + '" ' + (f.memoFor === t.id ? "selected" : "") + '>' + esc(t.name) +
      '</option>').join("") + '</select></label>';
}

function preferenceFields() {
  const choices = ["Worked examples", "Theory and definitions", "Calculations", "Python and code", "Exam practice"];
  return '<details class="preferences"><summary>Teaching preferences</summary><p class="caption">Choose what your tutor should emphasise.</p>' +
    choices.map(c => '<label class="option"><input type="checkbox" data-preference="' + esc(c) + '" ' + (state
      .preferences?.includes(c) ? "checked" : "") + '>' + esc(c) + '</label>').join("") + '</details>';
}
document.addEventListener("change", e => {
  const el = e.target;
  if (el.dataset.memo) {
    const f = catalog.files.find(x => x.id === el.dataset.memo);
    if (f) {
      if (f.role!=="Marking memorandum" || (el.value && !catalog.files.some(t=>t.id===el.value && memoTarget(f,t)))) {
        el.value=f.memoFor||"";
        report(Error("Choose a compatible paper in the same subject."));
        return;
      }
      const hadMemo=Object.hasOwn(f,"memoFor"),prior=f.memoFor;
      f.memoFor = el.value;
      try {
        catalogSave();
      } catch (err) {
        if (hadMemo) f.memoFor=prior;
        else delete f.memoFor;
        report(err);
      }
    }
  }
  if (el.dataset.preference) {
    state.preferences = Array.from(document.querySelectorAll("[data-preference]:checked"), x => x.dataset
      .preference);
    save();
  }
});
function formatExtracts(extracts) {
  return extracts.map(e =>
    e.role + (e.linkedTest ? " for " + e.linkedTest : "") + " · [" + e.source + "]\n" + e.text
  ).join("\n\n");
}
async function relevantExtracts(index = state.current, request = sourceRequest(), {query = "", limit = 12, maxChars = 24000} = {}) {
  request.check();
  const lesson = state.plan?.lessons?.[index];
  const scopeText = typeof query === "string" && query.trim()
    ? [query, state.notes]
    : lesson
      ? [lesson.title, ...(lesson.topics || []), ...(lesson.refs || []), state.notes]
      : [...(state.plan?.lessons || []).flatMap(l => [l.title, ...(l.topics || []), ...(l.refs || [])]), state.notes];
  const terms = new Set(scopeText.join(" ").toLowerCase().match(/[\p{L}\d]{3,}/gu) || []);
  const ordered = [...request.files].sort((a, b) => roleRank(a.role) - roleRank(b.role));
  const pool = [];
  let pos = 0, skippedFailed = 0;
  for (const f of ordered) {
    const doc = await readableSource(f, request, {skipFailed: true});
    request.check();
    if (!doc) { skippedFailed++; continue; }
    const linkedTest = request.files.find(x => x.id === f.memoFor)?.name || "";
    const rank = roleRank(f.role);
    for (const unit of doc.units || []) {
      const source = f.name + " · " + unit.ref;
      for (let start = 0; start < unit.text.length; start += 2400) {
        const text = unit.text.slice(start, start + 2550),
          haystack = (source + " " + text).toLowerCase();
        const score = [...terms].reduce((sum, t) => sum + (haystack.includes(t) ? 1 : 0), 0);
        pool.push({ file: f.id, role: f.role, rank, linkedTest, source, text, score, pos: pos++ });
      }
    }
  }
  if (!pool.length) {
    if (skippedFailed) throw Error("No readable documents are available in this subject. Open Documents to retry extraction.");
    return [];
  }
  pool.sort((a, b) => b.score - a.score || a.rank - b.rank || a.pos - b.pos);
  const chosen = [], seen = new Set();
  let chars = 0;
  const add = row => {
    if (!row || seen.has(row) || chosen.length >= limit) return;
    if (chosen.length && chars + row.text.length > maxChars) return;
    seen.add(row);
    chosen.push(row);
    chars += row.text.length;
  };
  const firstByFile = new Map();
  for (const row of pool) if (!firstByFile.has(row.file)) firstByFile.set(row.file, row);
  for (const row of firstByFile.values()) if (row.rank === 0) add(row);
  for (const row of firstByFile.values()) add(row);
  for (const row of pool) add(row);
  chosen.sort((a, b) => a.rank - b.rank || b.score - a.score || a.pos - b.pos);
  return chosen.map(({role, source, text, linkedTest}) => ({
    role, source, text, ...(linkedTest ? {linkedTest} : {})
  }));
}
