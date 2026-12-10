"use strict";

async function copyBackup() {
  const t = currentTest(),workspace=state,scope=sessionKey,opener=document.activeElement,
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
  if(state!==workspace || sessionKey!==scope || currentTest()!==t)return;
  $("#drawer-title").textContent = "Copy your answer backup";
  $("#transcript").innerHTML =
    '<p class="caption">Clipboard access is unavailable. Select and copy the backup below.</p><textarea class="answer" rows="18" aria-label="Answer backup" readonly></textarea>';
  $("#transcript textarea").value = text;
  openStudyDrawer(opener);
  $("#transcript textarea").focus();
  $("#transcript textarea").select();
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
    const next = recommendedLesson();
    return openLesson(next < 0 ? 0 : next);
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
    case "openrecommended":{const i=recommendedLesson();if(i>=state.plan.lessons.length)navigate(room.kind,room.id,"mock-exams");else if(i>=0)await openLesson(i);break;}
    case "prevlesson":if(state.current>0)await openLesson(state.current-1);break;
    case "road":adjustRoadmap(el.dataset.op,+el.dataset.i);break;
    case "openmock":
      await openLesson(state.plan.lessons.length);
      break;
    case "continue": {
      const r = selectedResult();
      const next = nextLessonIndex(state, Number(r.k.slice(7)));
      if(next>=state.plan.lessons.length)navigate(room.kind,room.id,"mock-exams");
      else await openLesson(next);
      break;
    }
    case "starttest": await startAssessment(); break;
    case "step": {const i=+el.dataset.i,sel=$("#step-"+i);if(sel)setExplorerStep(i,+sel.value+Number(el.dataset.d||0));break;}
  }
}
document.addEventListener("click", e => {
  if(e.target.closest('a.skip[href="#main"]')){
    e.preventDefault();
    $("#main").focus({preventScroll:true});
    $("#main").scrollIntoView({block:"start"});
    return;
  }
  const target = e.target.closest("button");
  if (!target || target.disabled) return;
  if (target.dataset.nav) {
    handleNav(target.dataset.nav);
    return;
  }
  if (target.dataset.action) handleAction(target).catch(err => {
    appendProblem(err);
    render();
  });
});
document.addEventListener("input", e => {
  const el = e.target;
  if (el.matches("textarea[data-key]")) putAnswer(el);
  else if (el.id === "notes") {state.notes = el.value;save();}
  else if (el.dataset.goal) {state.goal={...(state.goal||{}),[el.dataset.goal]:el.value};save();}
  else if (el.id.startsWith("sim-")) updateSim();
  else if (el.dataset.slider !== undefined) updateSliders(+el.dataset.slider);
});
document.addEventListener("change", e => {
  const el = e.target;
  if (el.matches("input[data-key]")) putAnswer(el);
  else if (el.dataset.goal) {state.goal={...(state.goal||{}),[el.dataset.goal]:el.value};save();}
  else if (el.dataset.file) {
    try {
      if (updateDocumentRole(el.dataset.file, el.value)) {
        save();
        render();
      }
    } catch (err) {
      const f = catalog.files.find(x => x.id === el.dataset.file);
      if (f) el.value = f.role;
      report(err);
    }
  } else if (el.id === "history") {
    state.last = el.value;
    save();
    render();
  } else if (el.dataset.explore) {
    setExplorerStep(+el.dataset.explore, +el.value);
  }
});
$("#drawer").addEventListener("close",()=>{
  const drawer=$("#drawer");
  // A queued close event may arrive after another modal has opened.
  if(drawer.open)return;
  const opener=drawerOpener;
  drawerOpener=null;
  const focused=document.activeElement;
  // Native dialog close restores focus synchronously, before the queued
  // close event. Never steal meaningful focus acquired since that close.
  if(focused?.isConnected && focused!==document.body &&
     focused!==document.documentElement && !drawer.contains(focused))return;
  if(opener?.isConnected && !opener.disabled)opener.focus({preventScroll:true});
  else $("#main").focus({preventScroll:true});
});
$("#drawer").addEventListener("click", e => {
  if (e.target === $("#drawer") && e.clientX < $("#drawer").getBoundingClientRect().left) $("#drawer").close();
});
document.addEventListener("submit",e=>{
 if(e.target.id!=="add-lesson-form")return;
 e.preventDefault();
 if(adjustRoadmap("add",$("#new-lesson-title").value,{topics:$("#new-lesson-topics").value,supp:$("#new-lesson-supp").checked}))toast("Lesson added.");
});
startLibrary();
