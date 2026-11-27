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
const key = "folio.exam-workspace.v1";
const fresh = () => ({
  view: "check",
  ready: false,
  files: [],
  notes: "",
  plan: null,
  current: 0,
  lessons: {},
  tests: {},
  answers: {},
  results: {},
  chats: [],
  last: null
});
let state = fresh(),
  storageOK = true;
try {
  const old = localStorage.getItem(key);
  if (old) state = {
    ...fresh(),
    ...JSON.parse(old)
  };
} catch {
  storageOK = false;
}
let busy = "",
  problem = "",
  retry = null,
  toastTimer;

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    storageOK = true;
  } catch {
    storageOK = false;
  }
  updateSaved();
}

function updateSaved() {
  const node = $("#saved");
  if (node) {
    node.textContent = storageOK ? "Saved on this device" : "Storage full · back up answers";
    node.parentElement.classList.toggle("warn", !storageOK);
  }
}

function toast(t) {
  $("#toast").textContent = t;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").textContent = "", 3800);
}

function message(who, text, id) {
  if (id && state.chats.some(c => c.id === id)) return;
  state.chats.push({
    who,
    text,
    id: id || uid(),
    time: Date.now()
  });
  $("#messages").textContent = state.chats.length;
  save();
}
const action = (id, label, kind = "alt", symbol = "") => '<button type="button" class="btn ' + kind +
  '" data-action="' + id + '">' + (symbol ? icon(symbol) : "") + esc(label) + '</button>';
const hero = (over, title, lead = "") => '<div class="hero"><div class="section-label">' + esc(over) +
  '</div><h1>' + esc(title) + '</h1>' + (lead ? '<p>' + esc(lead) + '</p>' : "") + '</div>';
const panel = (title, inner, cls = "") => '<section class="panel ' + cls + '">' + (title ? '<h2 class="block">' +
  esc(title) + '</h2>' : "") + inner + '</section>';
const sourceText = refs => list(refs).map(esc).join(" · ");
const simpleList = xs => '<ul class="list">' + list(xs).map(x => '<li>' + esc(x) + '</li>').join("") + '</ul>';
const activeKey = () => state.current === state.plan?.lessons.length ? "mock" : "lesson-" + state.current;
const currentTest = () => state.view === "check" ? SetupTest : state.tests[activeKey()];
const answersFor = id => state.answers[id] || {};
const total = test => leaves(test).reduce((n, p) => n + p.marks, 0);
const resultList = () => Object.values(state.results);

function combo(body, side) {
  return '<div class="columns"><div class="stack">' + body + '</div><aside class="stack side">' + side +
    '</aside></div>';
}

function change(view) {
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
async function run(label, fn) {
  if (busy) return;
  busy = label;
  problem = "";
  retry = null;
  render();
  try {
    await fn();
  } catch (e) {
    problem = errorText(e);
    retry = () => run(label, fn);
  } finally {
    busy = "";
    save();
    render();
  }
}

function progress(t) {
  busy = t;
  const p = $("#activity");
  if (p) p.textContent = t;
}
async function ask(task, context, image) {
  const bridge = window.parent.requestFolioTutor;
  if (typeof bridge !== "function") throw Error(
    "Open the tutor from the website homepage to use AI with your materials. The built-in course works here too."
    );
  const data = {
    task,
    context: JSON.stringify(context)
  };
  if (image) data.image = image;
  if (data.context.length > 185000) throw Error(
    "This lesson contains too much material for one request. Narrow the exam pointers and try again.");
  const r = await bridge({
    data
  });
  if (!r?.ok) throw Error(r?.error || "The tutor service is unavailable. Please retry.");
  const result = JSON.parse(r.content);
  if (!result || typeof result !== "object") throw Error("The tutor returned an incomplete response.");
  if (["transcribe", "digest"].includes(task) && !String(result.text || "").trim()) throw Error(
    "The tutor could not read the source. Try a clearer copy.");
  return result;
}
const navs = [
  ["check", "Workspace check", "shield"],
  ["materials", "Materials", "files"],
  ["roadmap", "Roadmap", "map"],
  ["lesson", "Study", "book"],
  ["results", "Results", "chart"]
];

function canOpen(v) {
  if (v === "check") return true;
  if (v === "materials") return state.ready;
  if (v === "results") return resultList().length > 0;
  return !!state.plan;
}

function activeNav() {
  return ["test", "lesson", "mock"].includes(state.view) ? "lesson" : state.view;
}

function render() {
  const nav = activeNav();
  $("#nav").innerHTML = navs.map(([v, name, ico]) => '<button class="navbtn ' + (nav === v ? "active" : "") +
    '" data-nav="' + v + '" ' + (canOpen(v) && !busy ? "" : "disabled") + (nav === v ? ' aria-current="page"' :
      "") + '>' + icon(ico) + esc(name) + (!canOpen(v) ? icon("lock", "tail") : "") + '</button>').join("");
  $("#messages").textContent = state.chats.length;
  const screens = {
    check: renderCheck,
    materials: renderMaterials,
    roadmap: renderRoadmap,
    lesson: renderLesson,
    test: renderTest,
    results: renderResults
  };
  const crumb = navs.find(n => n[0] === nav)?.[1] || "Workspace";
  const status = (busy ? '<div class="busy" id="activity" role="status">' + esc(busy) + '</div>' : "") + (problem ?
    '<div class="error" role="alert">' + esc(problem) + (retry ?
      ' <button data-action="retry"><u>Retry</u></button>' : "") + '</div>' : "");
  $("#main").innerHTML = '<div class="crumb">' + icon("book") +
    ' Workspace <span aria-hidden="true">/</span> <strong>' + esc(crumb) + '</strong></div>' + status + (screens[
      state.view] || renderCheck)();
  if (busy) $("#main").querySelectorAll("button,input,select,textarea").forEach(e => e.disabled = true);
  if (state.view === "test" || state.view === "check") updateProgress();
  updateSaved();
  updateSim();
}

function progressCard(test) {
  return '<section class="panel"><div class="folio-no">This assessment</div><h2>Answer progress</h2><div class="tally" id="tally"></div><div class="progress" id="meter" role="progressbar" aria-label="Answered questions"><span></span></div><div id="questionlinks"></div></section>';
}

function updateProgress() {
  const test = currentTest();
  if (!test || !$("#tally")) return;
  const a = answersFor(test.id);
  const groups = test.questions.map((q, i) => {
    const values = (q.parts || [q]).map(p => a[q.parts ? q.id + "." + p.id : q.id]);
    return {
      i,
      all: values.every(answered),
      some: values.some(answered)
    };
  });
  const count = groups.filter(g => g.all).length,
    n = groups.length,
    parts = leaves(test),
    filled = parts.filter(p => answered(a[p.key])).length;
  $("#tally").innerHTML = count + '<small> / ' + n + ' answered</small>';
  const m = $("#meter");
  m.setAttribute("aria-valuenow", filled);
  m.setAttribute("aria-valuemin", 0);
  m.setAttribute("aria-valuemax", parts.length);
  m.setAttribute("aria-valuetext", filled + " of " + parts.length + " answer fields completed");
  m.firstElementChild.style.width = (100 * filled / parts.length) + "%";
  $("#questionlinks").innerHTML = groups.map(g => '<div class="progressline"><span class="mini-check">' + (g.all ?
      "✓" : g.some ? "–" : "") + '</span><button data-action="jump" data-i="' + g.i + '">Question ' + (g.i + 1) +
    (g.some && !g.all ? " · partial" : "") + '</button></div>').join("");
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
  return '<textarea class="answer ' + (p.type === "programming" ? "code" : "") + '" data-key="' + k + '" id="' +
    id + '" aria-labelledby="label-' + k + '" rows="' + rows + '" placeholder="' + esc(p.placeholder || (p.type ===
      "programming" ? "Write your code here…" : p.type === "calculation" ? "Enter your calculation or answer…" :
      "Your answer…")) + '">' + esc(v) + '</textarea>';
}

function assessment(test) {
  return '<section class="panel test"><header class="testhead"><h2 class="label">' + icon("list") + (test.id ===
      "setup" ? "Interactive check" : "Assessment questions") + '</h2><span class="meta">' + test.questions.length +
    ' questions · ' + total(test) + ' marks</span></header>' +
    test.questions.map((q, i) => {
      const pts = q.parts ? q.parts.reduce((n, p) => n + p.marks, 0) : q.marks;
      return '<section id="question-' + i + '" class="question"><div class="row"><span class="qnum">QUESTION ' +
        String(i + 1).padStart(2, "0") + '</span><span class="marks">' + pts + ' mark' + (pts === 1 ? "" : "s") +
        '</span></div><h3 id="label-' + q.id + '">' + esc(q.prompt) + '</h3>' +
        (q.parts ? q.parts.map((p, j) => {
          const k = q.id + "." + p.id;
          return '<div class="subpart"><div class="row"><span class="qnum">(' + String.fromCharCode(97 + j) +
            ')</span><span class="marks">' + p.marks + ' marks</span></div><h4 id="label-' + k + '">' + esc(p
              .prompt) + '</h4>' + field(p, k, test) + '</div>';
        }).join("") : field(q, q.id, test)) +
        (test.id === "setup" ? "" : '<div class="partorigin">' + esc(q.origin || "Tutor-created practice") + (q
          .source ? " · " + esc(q.source) : "") + '</div>') + '</section>';
    }).join("") + '</section>';
}

function submission(test) {
  return panel("",
    '<div class="submitbox"><h2 class="smalltitle">Your practice submission</h2><div class="actions">' + action(
      "backup", "Backup Answers", "alt", "copy") + action("submit", "Submit Answers for Marking", "primary",
      "send") + '</div><p>' + (test.id === "setup" ? "Complete both questions to unlock your study materials." :
      "Partial submissions are accepted. Your answers stay on this device.") + '</p></div>');
}

function renderCheck() {
  return hero("Getting started", "Workspace check", "Try the answer tools before building your study roadmap.") +
    combo(assessment(SetupTest) + submission(SetupTest), progressCard(SetupTest) + panel("", icon("bulb") +
      '<h3>After the check</h3><p>Add your learning materials to build a course around your exam.</p>',
      "side-note"));
}

function renderMaterials() {
  const rows = state.files.map(f => '<div class="fileline">' + icon("files") + '<span class="filename">' + esc(f
      .name) + '</span><select class="sel" aria-label="Role for ' + esc(f.name) + '" data-file="' + f.id + '">' +
    ["Learning material", "Exam pointers", "Past paper"].map(r => '<option ' + (f.role === r ? "selected" : "") +
      '>' + r + '</option>').join("") + '</select><button class="square" data-action="remove" data-id="' + f.id +
    '" aria-label="Remove ' + esc(f.name) + '">×</button></div>').join("");
  return hero("Course setup", "Study materials", "Add the notes, slides and past papers you want to study.") +
    combo(panel("Your sources", '<label class="drop" id="drop">' + icon("upload") +
      '<b>Choose files or drop them here</b><span class="caption">PDF, Word, PowerPoint, Excel, images and text</span><input id="uploads" type="file" multiple accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.tsv,.json,.py,.cpp,.h,.java,.js,.html,.log,image/*"></label><div class="files">' +
      rows +
      '</div><label class="formlabel" for="notes">Exam pointers and topics to skip</label><textarea class="answer" id="notes" rows="4" placeholder="For example, focus on linked lists. I have already covered arrays.">' +
      esc(state.notes) +
      '</textarea><p class="caption" style="margin-top:10px">Your files stay on this device. Building a course sends their study content to the tutor. Images and scanned pages use AI transcription during import.</p><div class="actionrow">' +
      action("plan", "Build study roadmap", "primary", "arrow") + '</div>'), panel("", icon("book") +
      '<h3>Try a sample course</h3><p>Explore linear regression with two lessons, worked examples and a mock exam.</p><div class="actionrow">' +
      action("sample", "Open sample course") + '</div>', "side-note sample-card"));
}
async function addFiles(files) {
  const chosen = Array.from(files);
  if (!chosen.length) return;
  const queue = chosen.slice();
  return run("Reading your materials…", async () => {
    while (queue.length) {
      const f = queue[0];
      progress("Reading " + f.name + "…");
      const units = await Materials.read(f, ask, progress),
        id = uid();
      await Materials.put({
        id,
        units
      });
      state.files.push({
        id,
        name: f.name,
        role: "Learning material"
      });
      queue.shift();
      save();
    }
    toast("Materials added.");
  });
}
async function sourceBundle() {
  const entries = [];
  for (const f of state.files) {
    const obj = await Materials.get(f.id);
    if (!obj) throw Error("Please remove and re-add " + f.name + "; its local contents are unavailable.");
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
        const notes = [];
        for (let i = 0; i < packets.length; i++) {
          progress("Indexing " + f.name + " · " + (i + 1) + "/" + packets.length);
          notes.push((await ask("digest", {
            source: f.name,
            material: packets[i]
          })).text);
        }
        text = notes.join("\n");
        obj.digest = text;
        await Materials.put(obj);
      }
    }
    entries.push({
      file: f.name,
      role: f.role,
      text
    });
  }
  let combined = entries.map(e => e.role + " · " + e.file + "\n" + e.text).join("\n\n");
  while (combined.length > 78000) {
    const chunks = [];
    for (let i = 0; i < combined.length; i += 27000) {
      progress("Combining the source index…");
      chunks.push((await ask("digest", {
        text: combined.slice(i, i + 27000)
      })).text);
    }
    const next = chunks.join("\n");
    if (next.length >= combined.length) throw Error(
      "Your sources exceed one course index. Use narrower exam pointers or split the course.");
    combined = next;
  }
  return combined;
}
async function installPlan(plan, source) {
  if (typeof plan.subject !== "string" || !Array.isArray(plan.lessons) || plan.lessons.some(l => !l || typeof l
      .title !== "string" || !Array.isArray(l.topics) || !Array.isArray(l.refs))) throw Error(
    "The roadmap was incomplete. Retry generation.");
  if (!plan.lessons.length) throw Error(plan.format || "No remaining lessons match these exam pointers.");
  if (source) await Materials.put({
    id: "index-" + plan.id,
    units: [],
    digest: source
  });
  state.nextFailure = null;
  state.plan = plan;
  state.current = 0;
  state.lessons = {};
  state.tests = {};
  state.results = {};
  state.last = null;
  // Keep all original answers in the transcript. New tests use course-specific identities.
  message("Tutor", "Your " + plan.subject + " roadmap has " + plan.lessons.length + " lessons.");
  change("roadmap");
}
async function createPlan(sample) {
  if (!sample && !state.files.length) {
    toast("Add at least one learning source first.");
    return;
  }
  if (state.plan && !window.confirm(
      "Start a new course? This replaces the current roadmap and score history. Your submitted answers remain in Conversation."
      )) return;
  return run(sample ? "Opening the sample course…" : "Building your study roadmap…", async () => {
    if (sample) await installPlan({
      ...Sample,
      id: "sample-" + uid(),
      sample: true
    });
    else {
      const sources = await sourceBundle();
      const plan = await ask("roadmap", {
        sources,
        pointers: state.notes,
        preferences: answersFor("setup")
      });
      await installPlan({
        ...plan,
        id: uid(),
        scope: state.notes
      }, sources);
    }
  });
}

function renderRoadmap() {
  const p = state.plan;
  if (!p) return renderMaterials();
  const done = Object.keys(state.results).filter(k => k !== "mock").length;
  return hero("Study roadmap", p.subject, "Work through one lesson at a time, then take the mock exam.") + combo(
    panel("Course outline", '<p class="caption" style="margin-bottom:14px">' + esc(p.format) + '</p>' + p.lessons
      .map((l, i) => '<div class="road"><span class="number">' + String(i + 1).padStart(2, "0") +
        '</span><div><b>' + esc(l.title) + '</b><p>' + esc(l.difficulty) + ' · ' + sourceText(l.refs) +
        '</p><p>' + list(l.topics).map(esc).join(" · ") + '</p></div>' + (i <= done ?
          '<button class="btn alt" data-action="openlesson" data-i="' + i + '">' + (state.results["lesson-" + i] ?
            "Review" : "Study") + '</button>' : icon("lock")) + '</div>').join("") +
      '<div class="road"><span class="number">' + icon("list") +
      '</span><div><b>Final mock exam</b><p>Full course scope</p></div>' + (done === p.lessons.length ? action(
        "openmock", state.results.mock ? "Review" : "Start") : icon("lock")) + '</div>'), panel("Course progress",
      '<div class="tally">' + done + '<small> / ' + p.lessons.length +
      ' lessons</small></div><div class="progress"><span style="width:' + 100 * done / p.lessons.length +
      '%"></span></div><p class="caption">' + esc(p.sample ? "Built-in practice notes" : state.files.length +
        " uploaded sources") + '</p>', "simple-side"));
}
async function contextFor() {
  const p = state.plan;
  const index = await Materials.get("index-" + p.id);
  if (!index?.digest) throw Error("The source index is missing. Re-add the materials and rebuild the roadmap.");
  return {
    subject: p.subject,
    scope: p.scope,
    format: p.format,
    roadmap: p.lessons,
    sources: index.digest,
    revision: resultList().flatMap(r => r.priorities || []).slice(-10)
  };
}

function normalizeTest(raw, id, title) {
  if (!raw || !Array.isArray(raw.questions) || !raw.questions.length) throw Error(
    "The tutor returned an empty assessment. Retry generation.");

  function part(p) {
    if (!p || typeof p.prompt !== "string" || !p.prompt.trim() || !Number.isSafeInteger(p.marks) || p.marks < 1)
      throw Error("A question was missing a prompt or valid marks. Retry generation.");
    if (["single", "multi"].includes(p.type) && (!Array.isArray(p.options) || list(p.options).length < 2 || new Set(
        p.options).size !== p.options.length)) throw Error(
      "A choice question was missing options. Retry generation.");
    return p;
  }
  const questions = raw.questions.map((q, i) => {
    if (!q || typeof q.prompt !== "string") throw Error("A question was incomplete. Retry generation.");
    const clean = {
      ...q,
      id: "q" + (i + 1),
      origin: q.origin === "Original exam question" && q.source ? "Original exam question" :
        "Tutor-created practice"
    };
    if (q.parts) {
      if (!Array.isArray(q.parts) || !q.parts.length) throw Error(
      "A subquestion is missing. Retry generation.");
      clean.parts = q.parts.map((p, j) => ({
        ...part(p),
        id: "p" + (j + 1)
      }));
    } else part(clean);
    return clean;
  });
  return {
    id,
    title,
    subject: state.plan.subject,
    questions
  };
}
async function ensureLesson(i) {
  const k = "lesson-" + i;
  if (state.lessons[k]) return;
  const info = state.plan.lessons[i];
  const payload = state.plan.sample ? info : await ask("lesson", {
    ...await contextFor(),
    lesson: info
  });
  if (!Array.isArray(payload.sections) || !payload.sections.length || payload.sections.some(s => typeof s
      ?.title !== "string" || typeof s?.text !== "string")) throw Error(
    "The teaching material was incomplete. Retry this lesson.");
  state.lessons[k] = {
    ...info,
    sections: payload.sections
  };
  save();
}
async function ensureTest() {
  const k = activeKey();
  if (state.tests[k]) return;
  const mock = k === "mock",
    info = state.plan.lessons[state.current];
  const raw = state.plan.sample ? (mock ? Sample.mock : Sample.lessons[state.current]) : await ask(mock ? "mock" :
    "test", {
      ...await contextFor(),
      lesson: mock ? "Full course" : state.lessons[k]
    });
  state.tests[k] = normalizeTest(raw, state.plan.id + "/" + k, mock ? "Final mock exam" : "Lesson " + (state
    .current + 1) + " · " + info.title);
  save();
}

function openLesson(i) {
  if (!Number.isInteger(i) || i < 0 || i > state.plan.lessons.length) return;
  state.current = i;
  if (i === state.plan.lessons.length) {
    if (state.results.mock) {
      state.last = "mock";
      change("results");
    } else return run("Preparing the mock exam…", async () => {
      await ensureTest();
      change("test");
    });
  } else return run("Preparing your lesson…", async () => {
    await ensureLesson(i);
    change("lesson");
  });
}

function table(rows) {
  if (!Array.isArray(rows) || !rows.length) return "";
  return '<div class="scrollbox"><table>' + rows.filter(Array.isArray).map((row, i) => '<tr>' + row.map(x => i ?
    '<td>' + esc(x) + '</td>' : '<th>' + esc(x) + '</th>').join("") + '</tr>').join("") + '</table></div>';
}

function simulation() {
  return '<div class="sim"><svg class="plot" viewBox="0 0 300 125" role="img" aria-label="Predicted value over distance"><path d="M18 10V110H280 M18 60H280 M148 12V110" stroke="#404c40" stroke-width="1" fill="none"/><line id="simline" stroke="#d3ef96" stroke-width="3"/><circle id="simpoint" fill="#f5f7e8" r="4"/></svg><div class="sliders">' +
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

function sections(lesson) {
  return lesson.sections.map((s, i) => '<section><h3>' + esc(s.title) + '</h3><p>' + esc(s.text) + '</p>' + (s
      .code ? '<pre><code>' + esc(s.code) + '</code></pre>' : "") + table(s.table) + (s.simulation ===
      "regression" ? simulation() : "") + (Array.isArray(s.explorer?.steps) && s.explorer.steps.length ?
      '<div class="sim"><b>' + esc(s.explorer.title) + '</b><label class="formlabel" for="step-' + i +
      '">Explore each step</label><select id="step-' + i + '" class="sel" data-explore="' + i + '">' + s.explorer
      .steps.map((x, j) => '<option value="' + j + '">' + (j + 1) + '. ' + esc(x.label) + '</option>').join("") +
      '</select><p id="detail-' + i + '">' + esc(s.explorer.steps[0].detail) + '</p></div>' : "") + '</section>')
    .join("");
}

function renderLesson() {
  const lesson = state.lessons[activeKey()];
  if (!lesson) return renderRoadmap();
  return hero("Stage A · Lesson " + (state.current + 1), lesson.title, sourceTextPlain(lesson.refs)) + combo(panel(
    "", '<div class="prose">' + sections(lesson) + '</div>') + panel("", '<div class="actions">' + action(
    "starttest", state.results[activeKey()] ? "Review submitted assessment" : "Start Lesson Assessment",
    "primary", "arrow") + '</div>'), panel("Lesson scope", '<div class="metas"><span class="tag">' + esc(lesson
    .difficulty) + '</span></div>' + simpleList(lesson.topics), "simple-side"));
}

function sourceTextPlain(a) {
  return list(a).join(" · ");
}

function renderTest() {
  const t = currentTest();
  if (!t) return renderRoadmap();
  return hero(activeKey() === "mock" ? "Final examination" : "Stage B · Assessment", t.title, t.subject) + combo(
    assessment(t) + submission(t), progressCard(t));
}

function selectedResult() {
  return state.results[state.last] || resultList().at(-1);
}

function nextPreview(result) {
  if (result.k === "mock") return "";
  const index = Number(result.k.slice(7)) + 1;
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
    all = resultList(),
    sum = all.reduce((n, x) => n + x.earned, 0),
    possible = all.reduce((n, x) => n + x.max, 0);
  const history = Object.entries(state.results).map(([k, z]) => '<option value="' + esc(k) + '" ' + (k === r.k ?
    "selected" : "") + '>' + esc(state.tests[k].title) + ' · ' + z.earned + '/' + z.max + '</option>').join("");
  const rows = r.rows.map((row, i) => '<tr><td>' + esc(items[i].label) + '</td><td>' + row.earned + ' / ' + items[i]
    .marks + '</td><td>' + esc(row.feedback) + '</td></tr>').join("");
  const detail = r.rows.map((row, i) => '<details><summary>Question ' + esc(items[i].label) + ' · ' + esc(items[i]
      .prompt) + '</summary><p class="feedback"><b>Your answer</b>\n' + esc([r.answers[items[i].key] ??
      "[Unanswered]"
    ].flat().join(" | ") || "[Unanswered]") + '</p><p class="feedback"><b>Model answer</b>\n' + esc(row.model) +
    '</p></details>').join("");
  const next = r.k === "mock" ? action("toroad", "View roadmap") : action("continue", "Continue to " + (Number(r.k
    .split("-")[1]) + 1 === state.plan.lessons.length ? "mock exam" : "next lesson"), "primary", "arrow");
  return hero("Exam feedback", "Your results", test.title) + combo(panel("",
      '<div class="row"><div><span class="tiny">Assessment score</span><div class="score">' + r.earned + ' / ' + r
      .max + '</div></div><span class="marks">' + Math.round(r.earned / r.max * 100) +
      '%</span></div><div class="progress"><span style="width:' + r.earned / r.max * 100 +
      '%"></span></div><label for="history" class="formlabel">Assessment history</label><select id="history" class="sel">' +
      history + '</select>') + panel("Marking breakdown",
      '<div class="scrollbox"><table class="feedbacktable"><thead><tr><th>Question</th><th>Marks</th><th>Feedback</th></tr></thead><tbody>' +
      rows + '</tbody></table></div><div class="review">' + detail + '</div>') + panel("Revision priorities",
      simpleList(r.priorities) + (r.worked ? '<p class="feedback">' + esc(r.worked) + '</p>' : "")) +
    (state.nextFailure ? '<div class="error">Your score is saved. ' + esc(state.nextFailure) + '</div>' : "") +
    nextPreview(r) + panel("", "<div class='actions'>" + next + "</div>"), panel("Cumulative score",
      '<div class="tally">' + Math.round(sum / possible * 100) + '% </div><p class="caption">' + sum + ' of ' +
      possible + ' marks across ' + all.length + ' assessment' + (all.length === 1 ? "" : "s") + '.</p>',
      "simple-side") + panel("Strengths", simpleList(r.strengths), "simple-side") + panel("To revisit",
      simpleList(r.weaknesses), "simple-side"));
}
