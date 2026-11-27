"use strict";

function putAnswer(el) {
  const test = currentTest();
  if (!test) return;
  const draft = state.answers[test.id] || (state.answers[test.id] = {}),
    k = el.dataset.key;
  if (el.type === "checkbox") draft[k] = Array.from(document.querySelectorAll('input[data-key="' + k +
    '"]:checked'), x => x.value);
  else if (el.type !== "radio" || el.checked) draft[k] = el.value;
  save();
  updateProgress();
}
async function copyBackup() {
  const t = currentTest(),
    text = makeBackup(t, answersFor(t.id));
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    const tmp = document.createElement("textarea");
    tmp.value = text;
    tmp.style.cssText = "position:fixed;left:-10000px";
    document.body.append(tmp);
    tmp.select();
    try {
      copied = document.execCommand("copy");
    } catch {}
    tmp.remove();
  }
  if (copied) {
    toast("Answers copied to clipboard.");
    return;
  }
  $("#drawer-title").textContent = "Copy your answer backup";
  $("#transcript").innerHTML =
    '<p class="caption">Clipboard access is unavailable. Select and copy the backup below.</p><textarea class="answer" rows="18" aria-label="Answer backup" readonly></textarea>';
  $("#transcript textarea").value = text;
  $("#drawer").showModal();
  $("#transcript textarea").select();
}

function conversation() {
  $("#drawer-title").textContent = "Study conversation";
  $("#transcript").innerHTML = state.chats.length ? state.chats.map(c =>
      '<article class="bubble"><div class="tiny">' + esc(c.who) + ' · ' + esc(new Date(c.time).toLocaleTimeString(
      [], {
          hour: "2-digit",
          minute: "2-digit"
        })) + '</div><div class="submission">' + esc(c.text) + '</div></article>').join("") :
    '<p class="caption">Your submitted answers and tutor feedback will appear here.</p>';
  $("#drawer").showModal();
}

function gradeRows(test, answers, raw) {
  const parts = leaves(test);
  if (!Array.isArray(raw) || raw.length !== parts.length || new Set(raw.map(r => r?.key)).size !== parts.length)
    throw Error("The examiner omitted or repeated a question. Your submission is saved. Retry marking.");
  return parts.map(p => {
    const r = raw.find(x => x?.key === p.key);
    if (!r || typeof r.earned !== "number" || !Number.isFinite(r.earned) || typeof r.feedback !== "string" ||
      typeof r.model !== "string") throw Error("The examiner returned an incomplete mark. Retry marking.");
    return {
      key: p.key,
      earned: answered(answers[p.key]) ? Math.max(0, Math.min(p.marks, r.earned)) : 0,
      feedback: r.feedback,
      model: r.model,
      topic: r.topic || p.topic
    };
  });
}

function localInsights(test, rows) {
  const ps = leaves(test),
    strengths = [],
    weaknesses = [],
    priorities = [];
  rows.forEach((r, i) => {
    if (r.earned === ps[i].marks) strengths.push("Q" + ps[i].label + " · " + r.model);
    else {
      weaknesses.push("Q" + ps[i].label + " · " + r.feedback);
      priorities.push("Review Q" + ps[i].label + ". " + r.model);
    }
  });
  return {
    strengths: strengths.length ? strengths : ["Complete another practice set to identify a consistent strength."],
    weaknesses: weaknesses.length ? weaknesses : ["All available marks earned."],
    priorities: priorities.length ? priorities : ["Practise the same ideas with new values."],
    worked: rows.find((r, i) => r.earned < ps[i].marks)?.model || ""
  };
}
async function warmNext(k) {
  if (k === "mock") return;
  const i = Number(k.slice(7)) + 1;
  try {
    if (i < state.plan.lessons.length) await ensureLesson(i);
    else if (!state.tests.mock) {
      const raw = state.plan.sample ? Sample.mock : await ask("mock", {
        ...await contextFor(),
        lesson: "Full course"
      });
      state.tests.mock = normalizeTest(raw, state.plan.id + "/mock", "Final mock exam");
    }
    state.nextFailure = null;
  } catch (err) {
    state.nextFailure = "Next material could not load. " + errorText(err);
  }
  save();
}
async function submit() {
  const t = currentTest(),
    snapshot = structuredClone(answersFor(t.id)),
    text = makeBackup(t, snapshot);
  const previous = state.chats.findLast(c => c.who === "You" && c.test === t.id);
  if (!previous || previous.text !== text) {
    message("You", text);
    state.chats.at(-1).test = t.id;
    save();
  }
  if (t.id === "setup") {
    if (!leaves(t).every(p => answered(snapshot[p.key]))) {
      toast("Partial check saved. Complete both questions to unlock materials.");
      return;
    }
    state.ready = true;
    message("Tutor", "Workspace check complete. Add your learning materials or open the sample course.",
      "setup-complete");
    change("materials");
    return;
  }
  const k = activeKey();
  if (state.results[k]) {
    state.last = k;
    change("results");
    return;
  }
  return run("Marking your answers…", async () => {
    let raw, insights;
    if (state.plan.sample) {
      raw = markSample(t, snapshot);
      insights = localInsights(t, raw);
    } else {
      const res = await ask("mark", {
        ...await contextFor(),
        lesson: k === "mock" ? "Full course" : state.lessons[k],
        questions: leaves(t),
        answers: snapshot,
        previous: resultList().map(r => r.weaknesses).slice(-4)
      });
      raw = res.rows;
      insights = {
        strengths: list(res.strengths),
        weaknesses: list(res.weaknesses),
        priorities: list(res.priorities),
        worked: typeof res.worked === "string" ? res.worked : ""
      };
    }
    const rows = gradeRows(t, snapshot, raw),
      earned = rows.reduce((n, r) => n + r.earned, 0),
      max = total(t);
    state.results[k] = {
      k,
      answers: snapshot,
      rows,
      earned,
      max,
      ...insights
    };
    state.last = k;
    state.view = "results";
    state.nextFailure = null;
    save();
    const ps = leaves(t);
    message("Tutor", t.title + " · " + earned + "/" + max + " marks (" + Math.round(100 * earned / max) +
      "%)\n\n" + rows.map((r, i) => ps[i].label + ". " + r.earned + "/" + ps[i].marks + " · " + r
        .feedback + "\nModel answer: " + r.model).join("\n\n"), "marked/" + t.id);
    progress("Preparing your next study material…");
    render();
    window.scrollTo(0, 0);
    await warmNext(k);
  });
}

function handleNav(v) {
  if (!canOpen(v)) return;
  if (v === "lesson") {
    const first = state.plan.lessons.findIndex((_, i) => !state.results["lesson-" + i]);
    return openLesson(first < 0 ? state.plan.lessons.length : first);
  }
  change(v);
}
async function handleAction(el) {
  const a = el.dataset.action;
  if (a === "close") {
    $("#drawer").close();
    return;
  }
  if (a === "chat") {
    conversation();
    return;
  }
  if (busy) return;
  switch (a) {
    case "jump": {
      const section = $("#question-" + Number(el.dataset.i));
      section?.scrollIntoView({
        block: "center"
      });
      section?.querySelector("textarea,input")?.focus({
        preventScroll: true
      });
      break;
    }
    case "backup":
      await copyBackup();
      break;
    case "submit":
      await submit();
      break;
    case "retry":
      if (retry) await retry();
      break;
    case "sample":
      await createPlan(true);
      break;
    case "plan":
      await createPlan(false);
      break;
    case "remove": {
      const id = el.dataset.id;
      await Materials.remove(id);
      state.files = state.files.filter(f => f.id !== id);
      save();
      render();
      break;
    }
    case "toroad":
      change("roadmap");
      break;
    case "openlesson":
      await openLesson(Number(el.dataset.i));
      break;
    case "openmock":
      await openLesson(state.plan.lessons.length);
      break;
    case "continue": {
      const r = selectedResult();
      await openLesson(Number(r.k.slice(7)) + 1);
      break;
    }
    case "starttest": {
      const k = activeKey();
      if (state.results[k]) {
        state.last = k;
        change("results");
        break;
      }
      message("You", "Start Lesson Assessment · " + state.plan.lessons[state.current].title, "start/" + state.plan
        .id + "/" + k);
      await run("Preparing the lesson assessment…", async () => {
        await ensureTest();
        change("test");
      });
      break;
    }
  }
}
document.addEventListener("click", e => {
  const target = e.target.closest("button");
  if (!target || target.disabled) return;
  if (target.dataset.nav) {
    handleNav(target.dataset.nav);
    return;
  }
  if (target.dataset.action) handleAction(target).catch(err => {
    problem = errorText(err);
    render();
  });
});
document.addEventListener("input", e => {
  const el = e.target;
  if (el.matches("textarea[data-key]")) putAnswer(el);
  else if (el.id === "notes") {
    state.notes = el.value;
    save();
  } else if (el.id.startsWith("sim-")) updateSim();
});
document.addEventListener("change", e => {
  const el = e.target;
  if (el.matches("input[data-key]")) putAnswer(el);
  else if (el.id === "uploads") addFiles(el.files);
  else if (el.dataset.file) {
    const f = state.files.find(f => f.id === el.dataset.file);
    if (f) {
      f.role = el.value;
      save();
    }
  } else if (el.id === "history") {
    state.last = el.value;
    save();
    render();
  } else if (el.dataset.explore) {
    const idx = +el.dataset.explore;
    $("#detail-" + idx).textContent = state.lessons[activeKey()].sections[idx].explorer.steps[+el.value].detail;
  }
});
document.addEventListener("dragover", e => {
  if (e.target.closest("#drop")) {
    e.preventDefault();
    $("#drop").classList.add("drag");
  }
});
document.addEventListener("dragleave", e => {
  if (e.target.closest("#drop")) $("#drop")?.classList.remove("drag");
});
document.addEventListener("drop", e => {
  if (e.target.closest("#drop")) {
    e.preventDefault();
    if (!busy) addFiles(e.dataTransfer.files);
  }
});
$("#drawer").addEventListener("click", e => {
  if (e.target === $("#drawer") && e.clientX < $("#drawer").getBoundingClientRect().left) $("#drawer").close();
});
document.querySelectorAll("[data-icon]").forEach(el => el.innerHTML = icon(el.dataset.icon));
render();
