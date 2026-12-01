"use strict";
const catalogKey = "folio.library.v2";
const roles = ["Study guide", "Exam pointers", "Question bank", "Calculation test", "Programming test",
  "Marking memorandum", "Supplementary notes"
];
const accepts =
  ".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.tsv,.json,.py,.cpp,.h,.java,.js,.html,.log,.png,.jpg,.jpeg,.webp,.gif,.bmp";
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
const freshCatalog = () => ({
  files: [],
  folders: [],
  packs: [],
  legacy: false
});
const sdsFolderId = "sds600-study-materials";
const isSDSRoom = id => typeof id === "string" && (id === "sds600" || id.startsWith("sds600-"));
const scopeTitle = () => room?.name || "My library";
const visibleFiles = () => room?.kind === "doc" ? catalog.files.filter(f => f.id === room.id) :
  room?.kind === "folder" ? catalog.files.filter(f => f.folder === room.id) :
  room?.kind === "pack" && isSDSRoom(room.id) ? catalog.files.filter(f => f.folder === sdsFolderId) : [];

function catalogSave() {
  localStorage.setItem(catalogKey, JSON.stringify(catalog));
}

function localButton(id, label, cls = "alt", extra = "", symbol = "") {
  return '<button type="button" class="btn ' + cls + '" data-library="' + id + '" ' + extra + '>' + (symbol ? icon(
    symbol) : "") + esc(label) + '</button>';
}

function folderOptions(chosen, lead = "Keep separate") {
  return '<option value="">' + esc(lead) + '</option>' + catalog.folders.map(f => '<option value="' + esc(f.id) +
    '" ' + (f.id === chosen ? "selected" : "") + '>' + esc(f.name) + '</option>').join("");
}

function migrateLibrary() {
  const current = localStorage.getItem(catalogKey);
  if (current) return JSON.parse(current);
  const lib = freshCatalog(),
    raw = localStorage.getItem("folio.exam-workspace.v1");
  if (raw) {
    const old = JSON.parse(raw);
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
        for (const [k, v] of Object.entries(old.answers?.[t.id] || {})) localStorage.setItem(prefix + k, JSON
          .stringify(v));
      }
      const copy = JSON.stringify({
        ...old,
        ready: true,
        files: lib.files,
        view: ["check", "materials"].includes(old.view) ? "materials" : old.view
      });
      const dest = "folio.room.folder." + id;
      localStorage.setItem(dest, copy);
      if (localStorage.getItem(dest) !== copy) throw Error(
        "Your previous workspace could not be copied. The original is still available.");
      lib.legacy = true;
    }
  }
  localStorage.setItem(catalogKey, JSON.stringify(lib));
  return lib;
}

function startLibrary() {
  try {
    catalog = migrateLibrary();
    if (!catalog.folders.some(f => f.id === sdsFolderId)) {
      catalog.folders.push({id:sdsFolderId,name:"SDS600 · Statistics for Data Science"});
      catalogSave();
    }
  } catch (e) {
    catalog = freshCatalog();
    storageOK = false;
    problem = errorText(e);
  }
  window.addEventListener("hashchange", syncLocation);
  window.addEventListener("online", updateSaved);
  window.addEventListener("offline", updateSaved);
  syncLocation();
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

function syncLocation() {
  if (busy) return;
  const p = new URLSearchParams(location.hash.slice(1)),
    kind = p.get("kind"),
    id = p.get("id");
  if (kind==="folder" && id===sdsFolderId) {
    history.replaceState(null,"","#"+new URLSearchParams({kind:"pack",id:"sds600-training",tab:p.get("tab")||"teach"}).toString());
    return syncLocation();
  }
  let selection = null;
  if (kind === "doc") selection = catalog.files.find(f => f.id === id);
  if (kind === "folder") selection = catalog.folders.find(f => f.id === id);
  if (kind === "pack") selection = catalog.packs.find(f => f.id === id) || (Object.hasOwn(SDS600Modes.packs,id?.replace(/^sds600-mode-/,"")) && id.startsWith("sds600-mode-") ? {id,name:SDS600Modes.packs[id.slice(12)].subject} : id === "sds600-training" ? {id,name:SDS600Training.subject} : id === "sds600-v2" ? { id, name: "SDS600 · Exam revision v2" } : id === "sds600" ? {
    id,
    name: "SDS600 · Statistics for Data Science"
  } : id === "regression" ? {
    id,
    name: "Linear regression"
  } : null);
  const nextKey = selection ? "folio.room." + kind + "." + id : "";
  const changed = nextKey !== sessionKey;
  if (changed) {
    readToken++;
    clearPreview();
    pack = null;
    readerIndex = 0;
    if (sessionKey) save();
    sessionKey = nextKey;
    state = fresh();
    state.view = "materials";
    state.ready = true;
    if (nextKey) {
      try {
        const raw = localStorage.getItem(nextKey);
        if (raw) Object.assign(state, JSON.parse(raw));
      } catch (e) {
        problem = "Could not restore this study session. " + errorText(e);
      }
    }
    if (state.view === "check") state.view = "materials";
    if (kind === "pack" && id === "sds600") pack = SDS600Pack;
    if (kind === "pack" && id === "sds600-training") pack = SDS600Training;
    if (kind === "pack" && id === "sds600-v2") pack = SDS600Expanded;
    if (kind === "pack" && id?.startsWith("sds600-mode-")) pack = SDS600Modes.packs[id.slice(12)];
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
  tab = ["chat", "teach", "documents", "assessment", "results"].includes(p.get("tab")) ? p.get("tab") : "chat";
  if (changed) {
    problem = "";
    retry = null;
  }
  if (room?.kind === "pack" && !pack) {
    if (state.plan?.offline) pack = state.plan;
    else {
      render();
      const k = sessionKey;
      Materials.get("pack/" + id).then(record => {
        if (k === sessionKey) {
          pack = record?.pack;
          if (!pack) throw Error("The imported study pack could not be found.");
          initPack();
          render();
        }
      }).catch(report);
      return;
    }
  }
  if (room?.kind === "pack") initPack();
  if (room && tab === "assessment" && state.view !== "test" && state.tests[activeKey()]) state.view = "test";
  if (room && tab === "results" && resultList().length) state.view = "results";
  if (room && tab === "teach" && ["results", "test"].includes(state.view)) state.view = state.lessons[activeKey()] ?
    "lesson" : state.plan ? "roadmap" : "materials";
  if (changed) hydrateDrafts();
  render();
  const selected = visibleFiles()[readerIndex];
  if (selected && (!previewSource || previewSource.id !== selected.id) && (tab === "chat" || tab === "documents"))
    loadReader(selected);
}

function initPack() {
  if (!pack || state.plan) return;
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
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = "";
  previewSource = null;
  signature = "";
}
async function loadReader(f) {
  const token = ++readToken;
  clearPreview();
  try {
    const obj = await Materials.get(f.id);
    if (token !== readToken) return;
    previewSource = obj || {
      id: f.id,
      units: []
    };
    if (obj?.blob && (/^image\//.test(obj.blob.type) || f.name.toLowerCase().endsWith(".pdf"))) previewUrl = URL
      .createObjectURL(obj.blob);
    paintReader();
  } catch (e) {
    if (token === readToken) report(e);
  }
}
async function readableSource(f) {
  const record = await Materials.get(f.id);
  if (!record) throw Error("The source is missing on this device: " + f.name);
  if (record.units?.length) return record;
  if (!record.blob) throw Error("Please upload " + f.name + " again to read its contents.");
  progress("Reading " + f.name + "…");
  record.units = await Materials.read(new File([record.blob], f.name, {
    type: record.blob.type
  }), ask, progress);
  await Materials.put(record);
  if (previewSource?.id === f.id) previewSource = record;
  return record;
}

function report(e) {
  problem = errorText(e);
  render();
}

function hintsFor(file) {
  const n = file.toLowerCase();
  if (/memo|marking/.test(n)) return roles[5];
  if (/pointer/.test(n)) return roles[1];
  if (/bank|past.paper/.test(n)) return roles[2];
  if (/python|programming/.test(n)) return roles[4];
  if (/calculation/.test(n)) return roles[3];
  if (/notes/.test(n)) return roles[6];
  return roles[0];
}
async function addFiles(files, folder) {
  const queue = Array.from(files);
  if (!queue.length) return;
  return run("Saving your documents…", async () => {
    while (queue.length) {
      const f = queue[0],
        ext = "." + f.name.split(".").at(-1).toLowerCase();
      if (!accepts.split(",").includes(ext)) throw Error("Unsupported file: " + f.name +
        ". Choose a PDF, modern Office file, text, code or image.");
      const id = uid(),
        meta = {
          id,
          name: f.name,
          role: hintsFor(f.name),
          folder,
          created: Date.now(),
          size: f.size
        };
      let units = [];
      if (![".pdf", ".jpg", ".jpeg", ".gif", ".webp", ".png", ".bmp"].includes(ext)) units = await Materials
        .read(f, ask, progress);
      await Materials.put({
        id,
        blob: f,
        units
      });
      catalog.files.push(meta);
      try {
        catalogSave();
      } catch (e) {
        catalog.files.pop();
        throw e;
      }
      queue.shift();
      progress("Saving documents · " + queue.length + " remaining");
    }
    listing = "documents";
    filterFolder = folder;
    toast("Documents added.");
  });
}

function groupForm() {
  return '<form id="folder-form" class="compact-form"><label for="folder-name">Folder name</label><input id="folder-name" maxlength="100" required placeholder="e.g. Statistics for Data Science"><button class="btn primary">Create folder</button></form>';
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
  const folders=[{id:sdsFolderId,name:"SDS600 · Statistics for Data Science"},...catalog.folders.filter(f=>f.id!==sdsFolderId)];
  return '<div class="doc-grid" aria-label="Subject folders">'+folders.map(f=>
    '<button class="folder-card subject-card" data-library="folder" data-id="'+esc(f.id)+'">'+icon("folder")+
    '<strong>'+esc(f.name)+'</strong><span>'+ (f.id===sdsFolderId?
      '14 lessons · 114 theory MCQs · 2 mock exams · '+catalog.files.filter(d=>d.folder===f.id).length+' documents':
      catalog.files.filter(d=>d.folder===f.id).length+' documents')+'</span></button>'
  ).join("")+catalog.packs.map(p=>'<button class="folder-card subject-card" data-library="pack" data-id="'+esc(p.id)+'">'+icon("folder")+'<strong>'+esc(p.name)+'</strong><span>Imported study workspace</span></button>').join("")+'</div>';
}
function renderLibrary() {
  return '<div class="library-page"><div class="library-intro"><h1>My learning library</h1><p>Choose a subject to open its lessons, documents, assessments and results in one workspace.</p></div>'+
    '<section class="upload-zone" id="drop"><span class="upload-symbol">'+icon("upload")+'</span><h2>Add learning materials</h2><p>Choose the subject folder for your documents.</p><div class="upload-target"><label for="destination">Add to</label><select class="sel" id="destination">'+
    folderOptions(filterFolder, "Choose a subject folder or keep separate")+'</select></div><label class="btn primary upload-label">'+icon("upload")+'Choose files<input id="library-upload" class="sr" type="file" multiple accept="'+accepts+'"></label><span class="file-help">PDF, Word, PowerPoint, Excel, images, text and code</span>'+
    localButton("paste","Paste text","linkbtn")+'</section>'+
    '<section class="shelf"><div class="shelf-title"><h2>Your subject folders</h2>'+localButton("newfolder","New subject folder","primary")+'</div>'+renderSubjectFolders()+'</section>'+
    '<section class="shelf"><details><summary>Manage documents and imported study packs</summary><div class="shelf-title"><h2>All documents</h2><input id="search-library" aria-label="Search documents" type="search" placeholder="Search documents" value="'+esc(search)+'"></div>'+
    '<div id="collection">'+renderCollection()+'</div><div class="actions"><label class="btn alt upload-label">Import study pack<input class="sr" id="import-pack" type="file" accept=".json"></label></div></details></section></div>';
}

function sdsFolderNav() {
  if (room?.kind !== "pack" || (!isSDSRoom(room.id) && room.id!=="regression")) return "";
  const link=(id,label)=>localButton("pack",label,room.id===id?"primary":"alt",'data-id="'+id+'"');
  return '<section class="panel" aria-label="SDS600 study folder"><div class="section-label">SDS600 · Study folder</div><div class="actions">'+
    link("sds600-training","Lessons & training")+link("sds600-mode-mcq","MCQ quick revision")+
    '</div><details><summary>Previous assessments & saved answers</summary><div class="actions">'+
    link("sds600-v2","Previous revision v2")+link("sds600","Original v1")+
    link("sds600-mode-math","Previous mathematics mode")+link("sds600-mode-python","Previous Python mode")+link("regression","Linear regression sample (archive)")+
    '</div><p class="caption">Archived rooms retain their original questions, answers and results.</p></details></section>';
}
function roomNavigation() {
  return '<div class="room-head">' + localButton("home", "Library", "linkbtn", "", "back") + '<h1>' + esc(
    scopeTitle()) + '</h1></div>' + sdsFolderNav() + '<nav aria-label="Workspace tabs" class="room-tabs">' + [
    ["chat", "Chat"],
    ["documents", "Documents"],
    ["teach", "Teach"],
    ["assessment", "Assessment"],
    ["results", "Results"]
  ].map(([id, name]) => '<button data-library="tab" data-id="' + id + '" ' + (tab === id ? 'aria-current="page"' :
    "") + '>' + esc(name) + '</button>').join("") + '</nav>';
}

function readerPanel() {
  const fs = visibleFiles();
  if (!fs.length) return panel(room.kind === "pack" ? "Study pack" : "Documents", room.kind === "pack" ?
    '<p class="caption">' + esc(state.plan?.format || "Offline study pack") + '</p><div class="actions">' +
    localButton("to-teach", "Open Teach", "primary") + localButton("export-pack", "Export study pack") +
    '</div>' : '<p class="caption">Add documents to this folder from your library.</p>');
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
    "Read document text", "alt");
  body.innerHTML = '<p class="reader-name">' + esc(f.name) + '</p>' + media + (media ?
    '<details><summary>Text transcript</summary>' + transcript + '</details>' : transcript);
}

function renderChat() {
  const history = state.chats.map(c => '<article class="bubble"><b>' + esc(c.who) + '</b><div class="submission">' +
    esc(c.text) + '</div></article>').join("");
  return '<div class="room-columns"><section class="chat-panel panel"><h2>Document chat</h2><div class="chat-scroll"><div class="opening"><span class="chat-symbol">' +
    icon("chat") + '</span><h3>What would you like to do with ' + (room.kind === "folder" ? "these documents" : room
      .kind === "pack" ? "this study pack" : "this document") + '?</h3><div class="suggestions">' + [
      "Explain a concept", "Make revision notes", "Study for my exam"
    ].map(t => localButton("suggest", t, "alt", 'data-prompt="' + t + '"')).join("") + '</div></div>' + history +
    '</div><form id="chat-form"><label class="sr" for="chat-input">Ask about your document</label><textarea id="chat-input" rows="2" maxlength="5000" placeholder="Ask a question about your document…">' +
    esc(state.chatDraft || "") + '</textarea><button class="btn primary" aria-label="Send message">' + icon(
    "send") +
    '</button></form><small class="caption">AI chat requires authorised access. Offline study packs work on this device.</small></section>' +
    readerPanel() + '</div>';
}
async function sendChat() {
  const value = state.chatDraft || "";
  if (!value.trim()) return;
  const thread = state.chats.slice(-8).map(c => ({
    speaker: c.who,
    text: c.text.slice(0, 3000)
  }));
  const last = state.chats.at(-1);
  const msg = last?.who === "You" && last.text === value ? last.id : uid();
  return run("Reading your question…", async () => {
    message("You", value, msg);
    const sources = room.kind === "pack" ? state.plan.lessons.map(l => l.title + "\n" + (l.sections || [])
        .map(s => [s.text, s.code].filter(Boolean).join("\n")).join("\n")).join("\n").slice(0, 72000) :
      await sourceBundle();
    if (!sources) throw Error("Add at least one document to this folder first.");
    const r = await ask("chat", {
      question: value,
      conversation: thread,
      sources,
      title: scopeTitle()
    });
    if (typeof r.answer !== "string" || !r.answer.trim()) throw Error(
      "The tutor returned no answer. Retry your question.");
    message("Tutor", r.answer, msg + "-reply");
    state.chatDraft = "";
    save();
  });
}

function render() {
  const status = (busy ? '<div class="busy" id="activity" role="status">' + esc(busy) + '</div>' : "") + (problem ?
    '<div class="error" role="alert">' + esc(problem) + (retry ?
      ' <button data-action="retry"><u>Retry</u></button>' : "") + '</div>' : "");
  document.body.dataset.surface = area === "library" ? "library" : tab;
  let body;
  if (!room) body = renderLibrary();
  else if (tab === "chat") body = renderChat();
  else if (tab === "documents") body = (room.kind==="pack" && isSDSRoom(room.id) ?
    '<section class="panel"><h2>Shared SDS600 documents</h2><p>Upload your statistics guide, practice papers, memoranda and notes here. They stay in this folder across SDS600 modes.</p><label class="btn primary upload-label">Add SDS600 documents<input id="sds-upload" class="sr" type="file" multiple accept="'+accepts+'"></label></section>' : "") + readerPanel();
  else if (tab === "results") body = historyView();
  else if (tab === "assessment") body = assessmentView();
  else body = renderTeaching();
  $("#main").innerHTML = (room ? roomNavigation() : "") + status + body;
  if (busy) $("#main").querySelectorAll("button,input,select,textarea").forEach(el => el.disabled = true);
  updateProgress();
  updateSim();
  updateOutlier();
  updateSaved();
  paintReader();
}

function modal(title, inner) {
  $("#drawer-title").textContent = title;
  $("#transcript").innerHTML = inner;
  $("#drawer").showModal();
}

function roomsTab(next) {
  navigate(room.kind, room.id, next);
}
async function libraryAction(el) {
  const a = el.dataset.library,
    id = el.dataset.id;
  if (busy) return;
  switch (a) {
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
      modal("New folder", groupForm());
      break;
    case "paste":
      modal("Paste study material",
        '<form class="compact-form" id="paste-form"><label for="paste-title">Document name</label><input id="paste-title" required maxlength="100"><label for="paste-body">Text</label><textarea id="paste-body" class="answer" rows="8" required></textarea><button class="btn primary">Save document</button></form>'
        );
      break;
    case "document":
      navigate("doc", id);
      break;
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
    case "suggest":
      if (el.dataset.prompt === "Study for my exam") {
        roomsTab("teach");
        break;
      }
      state.chatDraft = el.dataset.prompt === "Explain a concept" ?
        "Explain the main concept in this document with an example." :
        "Make revision notes from this material with source references.";
      save();
      render();
      $("#chat-input").focus();
      break;
    case "transcript":
      await run("Reading document text…", async () => {
        previewSource = await readableSource(visibleFiles()[readerIndex]);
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
  if (el.id === "library-upload") addFiles(el.files, $("#destination").value).catch(report);
  if (el.id === "sds-upload") addFiles(el.files, sdsFolderId).catch(report);
  if (el.dataset.move) {
    const f = catalog.files.find(d => d.id === el.dataset.move);
    if (f) {
      const prior = f.folder;
      f.folder = el.value;
      try {
        catalogSave();
        render();
      } catch (err) {
        f.folder = prior;
        report(err);
      }
    }
  }
  if (el.id === "reader-file") {
    readerIndex = Number(el.value);
    loadReader(visibleFiles()[readerIndex]);
  }
  if (el.id === "import-pack") importPack(el.files[0]).catch(report);
});
document.addEventListener("submit", e => {
  const f = e.target;
  if (!["chat-form", "folder-form", "paste-form"].includes(f.id)) return;
  e.preventDefault();
  if (f.id === "chat-form") {
    sendChat().catch(report);
    return;
  }
  if (f.id === "folder-form") {
    const name = $("#folder-name").value.trim();
    if (!name) return;
    if (catalog.folders.some(x => x.name.toLowerCase() === name.toLowerCase())) {
      toast("That folder already exists.");
      return;
    }
    const id = uid();
    catalog.folders.push({
      id,
      name
    });
    try {
      catalogSave();
      filterFolder = id;
    } catch (err) {
      catalog.folders.pop();
      report(err);
      return;
    }
    $("#drawer").close();
    render();
    toast("Folder created.");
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

function memoSelect(f) {
  if (f.role !== "Marking memorandum") return "";
  return '<label class="caption">Marking guide for <select class="sel" data-memo="' + esc(f.id) +
    '"><option value="">Select a test</option>' +
    state.files.filter(t => t.id !== f.id && ["Question bank", "Calculation test", "Programming test", "Past paper"]
      .includes(t.role))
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
      f.memoFor = el.value;
      try {
        catalogSave();
      } catch (err) {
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
async function relevantExtracts(index = state.current) {
  const lesson = state.plan?.lessons[index];
  const terms = new Set([lesson?.title, ...(lesson?.topics || []), ...(lesson?.refs || []), state.notes].join(" ")
    .toLowerCase().match(/[\p{L}\d]{3,}/gu) || []);
  const pool = [];
  for (const f of state.files) {
    const doc = await readableSource(f);
    for (const unit of doc.units || []) {
      const source = f.name + " · " + unit.ref;
      for (let start = 0; start < unit.text.length; start += 2400) {
        const text = unit.text.slice(start, start + 2550),
          haystack = (source + " " + text).toLowerCase();
        const score = [...terms].reduce((sum, t) => sum + (haystack.includes(t) ? 1 : 0), 0);
        pool.push({
          file: f.id,
          role: f.role,
          source,
          text,
          score
        });
      }
    }
  }
  pool.sort((a, b) => b.score - a.score);
  const preferred = new Map();
  for (const row of pool)
    if (!preferred.has(row.file)) preferred.set(row.file, row);
  return [...new Set([...preferred.values(), ...pool])].slice(0, 12).map(({
    role,
    source,
    text
  }) => ({
    role,
    source,
    text
  }));
}
