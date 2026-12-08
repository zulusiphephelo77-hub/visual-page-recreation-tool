"use strict";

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
function handleNav(v) {
  if (!canOpen(v)) return;
  if (v === "lesson") {
    const submitted=submittedKeys();
    const first = state.plan.lessons.findIndex((_, i) => !submitted.has("lesson-" + i));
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
    case "starttest": await startAssessment(); break;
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
  else if (el.dataset.file) {
    const f = state.files.find(f => f.id === el.dataset.file);
    if (f) {
      f.role = el.value;
      catalogSave();save();render();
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
$("#drawer").addEventListener("click", e => {
  if (e.target === $("#drawer") && e.clientX < $("#drawer").getBoundingClientRect().left) $("#drawer").close();
});
startLibrary();
