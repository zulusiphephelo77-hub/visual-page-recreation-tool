"use strict";
/* Folio microinteractions — progressive enhancement only.
   Rules: never create, replace or modify answer fields; never block app code if anything here fails. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const main = $("#main");
  if (!main) return;

  /* Workspace tabs: indicator follows the current tab in Folio's live room navigation. */
  function placeNav() {
    const nav = $(".room-tabs", main);
    if (!nav) return;
    const a = $('[aria-current="page"]', nav);
    nav.style.setProperty("--ind-o", a ? "1" : "0");
    if (!a) return;
    nav.style.setProperty("--ind-x", a.offsetLeft + "px");
    nav.style.setProperty("--ind-w", a.offsetWidth + "px");
  }
  new MutationObserver(placeNav).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-current"] });
  placeNav();
  requestAnimationFrame(() => requestAnimationFrame(placeNav));
  addEventListener("resize", placeNav);

  /* Text swap: hover/focus reveals a friendlier label without changing the button width */
  const HINTS = { plan: "Let's go", sample: "Try it out", toroad: "Show me the way", submit: "Send it in", backup: "Copy everything", starttest: "Begin", "continue": "Onward", openlesson: "Open it", openmock: "Open it" };
  function decorate(root) {
    root.querySelectorAll(".btn[data-action]").forEach((b) => {
      const hint = HINTS[b.dataset.action];
      if (!hint || b.dataset.swapped || b.disabled) return;
      const last = b.lastChild;
      if (!last || last.nodeType !== 3 || !last.textContent.trim()) return;
      const label = last.textContent.trim();
      if (!b.hasAttribute("aria-label")) b.setAttribute("aria-label", label);
      const wrap = document.createElement("span");
      wrap.className = "swap";
      const a = document.createElement("span"), c = document.createElement("span");
      a.className = "swap-a"; a.textContent = label;
      c.className = "swap-b"; c.textContent = hint; c.setAttribute("aria-hidden", "true");
      wrap.append(a, c);
      last.replaceWith(wrap);
      b.dataset.swapped = "1";
    });
  }

  /* View changes: staggered entrance + celebration. Typing never re-triggers this. */
  let lastView = null, enterTimer = 0;
  const view = () => (typeof state !== "undefined" && state && state.view) || "";
  new MutationObserver((muts) => {
    decorate(main);
    for (const m of muts) {
      if (m.target.id === "tally") { m.target.classList.remove("tick"); void m.target.offsetWidth; m.target.classList.add("tick"); }
    }
    const v = view();
    if (muts.some((m) => m.target === main) && v !== lastView) {
      lastView = v;
      main.classList.remove("enter"); void main.offsetWidth; main.classList.add("enter");
      clearTimeout(enterTimer); enterTimer = setTimeout(() => main.classList.remove("enter"), 900);
      if (v === "results") {
        const pct = parseInt(($(".tally", main) || {}).textContent, 10);
        if (pct >= 70) celebrate();
      }
    }
  }).observe(main, { childList: true, subtree: true });
  decorate(main);

  /* Spotlight: panels glow where the pointer is */
  if (matchMedia("(hover: hover)").matches) {
    addEventListener("pointermove", (e) => {
      const p = e.target.closest && e.target.closest(".panel");
      if (!p) return;
      const r = p.getBoundingClientRect();
      p.style.setProperty("--mx", e.clientX - r.left + "px");
      p.style.setProperty("--my", e.clientY - r.top + "px");
    }, { passive: true });
  }

  /* Save status: pulse while typing, ring once the browser store accepted it (never claims success if it failed) */
  const rs = $(".railsave");
  let saveTimer = 0;
  document.addEventListener("input", (e) => {
    if (!rs || !e.target.matches || !e.target.matches("textarea,input[data-key]")) return;
    rs.classList.add("saving"); rs.classList.remove("flash");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      rs.classList.remove("saving");
      if (typeof storageOK === "undefined" || storageOK) {
        rs.classList.add("flash"); setTimeout(() => rs.classList.remove("flash"), 900);
      }
    }, 450);
  }, true);

  /* Toast: replay the entrance whenever the message changes */
  const toastEl = $("#toast");
  if (toastEl) new MutationObserver(() => {
    if (!toastEl.textContent) return;
    toastEl.classList.remove("pop"); void toastEl.offsetWidth; toastEl.classList.add("pop");
    toastEl.style.setProperty("--n", String(Date.now()));
    // restart the drain bar
    toastEl.style.animation = "none"; void toastEl.offsetWidth; toastEl.style.animation = "";
  }).observe(toastEl, { childList: true, characterData: true, subtree: true });

  /* Edge-aware value bubble for sliders: stays inside its panel */
  const tip = document.createElement("div");
  tip.className = "rtip"; tip.setAttribute("aria-hidden", "true");
  document.body.append(tip);
  let tipHide = 0;
  function showTip(el) {
    const r = el.getBoundingClientRect(), min = +el.min || 0, max = +el.max || 100;
    const pct = max === min ? 0 : (el.value - min) / (max - min), thumb = 16;
    const x = r.left + thumb / 2 + pct * (r.width - thumb);
    const box = (el.closest(".panel") || el.parentElement).getBoundingClientRect();
    tip.textContent = el.value; tip.classList.add("on");
    const w = tip.offsetWidth, cx = Math.max(box.left + 6 + w / 2, Math.min(box.right - 6 - w / 2, x));
    tip.style.transform = "translate(" + cx + "px," + (r.top - 34) + "px) translateX(-50%)";
    clearTimeout(tipHide); tipHide = setTimeout(() => tip.classList.remove("on"), 900);
  }
  document.addEventListener("input", (e) => { if (e.target.matches && e.target.matches("#main input[type=range]")) showTip(e.target); });
  document.addEventListener("pointerdown", (e) => { if (e.target.matches && e.target.matches("#main input[type=range]")) showTip(e.target); });

  /* Hold to confirm (1200ms linear, release early to cancel) — used for destructive actions */
  function holdConfirm(message, title) {
    return new Promise((resolve) => {
      const d = document.createElement("dialog");
      d.className = "holddlg"; d.setAttribute("aria-labelledby", "hd-t");
      d.innerHTML = '<h2 id="hd-t"></h2><p id="hd-m"></p><div class="hdrow"><button type="button" class="btn alt" data-c>Cancel</button>' +
        '<button type="button" class="holdbtn" data-h aria-describedby="hd-h"><span class="holdfill"></span>' +
        '<span class="hl hl-a">Hold to confirm</span><span class="hl hl-b">Keep holding…</span><span class="hl hl-c">Confirmed</span></button></div>' +
        '<p class="hdhint" id="hd-h">Hold for 1.2 seconds. Release early to cancel. With a keyboard, hold Space or Enter.</p>';
      $("#hd-t", d).textContent = title || "Are you sure?";
      $("#hd-m", d).textContent = message;
      document.body.append(d);
      const btn = $("[data-h]", d);
      let timer = 0, finished = false;
      const end = (ok) => { if (finished) return; finished = true; clearTimeout(timer); d.close(); d.remove(); resolve(ok); };
      const start = () => {
        if (finished || btn.classList.contains("holding")) return;
        btn.classList.add("holding");
        timer = setTimeout(() => { btn.classList.remove("holding"); btn.classList.add("done"); setTimeout(() => end(true), 260); }, 1200);
      };
      const stop = () => { if (btn.classList.contains("done")) return; clearTimeout(timer); btn.classList.remove("holding"); };
      btn.addEventListener("pointerdown", (e) => { e.preventDefault(); start(); });
      ["pointerup", "pointerleave", "pointercancel", "blur"].forEach((t) => btn.addEventListener(t, stop));
      btn.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); start(); } });
      btn.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") stop(); });
      $("[data-c]", d).addEventListener("click", () => end(false));
      d.addEventListener("cancel", (e) => { e.preventDefault(); end(false); });
      d.showModal();
      $("[data-c]", d).focus();
    });
  }

  /* A small burst for strong results (skipped for reduced motion) */
  function celebrate() {
    if (reduce()) return;
    const box = document.createElement("div");
    box.className = "confetti"; box.setAttribute("aria-hidden", "true");
    const colors = ["#d3ef96", "#f7d491", "#9fd3c0", "#f2f3e9"];
    for (let i = 0; i < 46; i++) {
      const p = document.createElement("i");
      p.style.left = 20 + Math.random() * 60 + "%";
      p.style.background = colors[i % colors.length];
      p.style.setProperty("--x", (Math.random() - 0.5) * 360 + "px");
      p.style.setProperty("--r", (Math.random() - 0.5) * 1080 + "deg");
      p.style.setProperty("--d", 1.5 + Math.random() * 1.2 + "s");
      p.style.setProperty("--w", Math.random() * 0.25 + "s");
      box.append(p);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 3200);
  }


  /* Drag to reorder the source list (grip + pointer, or Space / arrows / Space / Esc).
     Order matters: sources are read top to bottom, so pointers or the study guide can go first. */
  const GRIP = '<svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true" focusable="false"><g fill="currentColor"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></g></svg>';
  const live = document.createElement("div");
  live.setAttribute("role", "status"); live.setAttribute("aria-live", "polite"); live.className = "sr-only";
  document.body.append(live);
  const rowsOf = (list) => [...list.children].filter((c) => c.classList.contains("fileline"));
  const rowId = (row) => { const field = row.querySelector("[data-file]"); return field ? field.dataset.file : ""; };
  const rowName = (row) => { const n = row.querySelector(".filename"); return n ? n.textContent : "file"; };

  function decorateList() {
    main.querySelectorAll(".files").forEach((list) => {
      const rows = rowsOf(list);
      rows.forEach((row) => {
        if (row.querySelector(".grip")) return;
        const g = document.createElement("button");
        g.type = "button"; g.className = "grip"; g.innerHTML = GRIP;
        g.setAttribute("aria-label", "Reorder " + rowName(row) + ". Press Space to pick up, arrow keys to move, Space to drop, Escape to cancel.");
        g.setAttribute("aria-pressed", "false");
        row.prepend(g);
      });
      let hint = list.nextElementSibling;
      const has = hint && hint.classList.contains("reorder-hint");
      if (rows.length > 1 && !has) {
        hint = document.createElement("p");
        hint.className = "caption reorder-hint";
        hint.textContent = "Drag the grip to reorder. Sources are read top to bottom.";
        list.after(hint);
      } else if (rows.length < 2 && has) hint.remove();
    });
  }
  new MutationObserver(decorateList).observe(main, { childList: true, subtree: true });
  decorateList();

  function commitOrder(list) {
    const ids = rowsOf(list).map(rowId);
    if (typeof state === "undefined" || !Array.isArray(state.files)) return;
    const byId = new Map(state.files.map((f) => [f.id, f]));
    const next = ids.map((i) => byId.get(i)).filter(Boolean);
    if (next.length !== state.files.length) return; // never drop a file because of a reorder
    state.files = next;
    if (typeof save === "function") save();
  }

  /* pointer drag */
  main.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest && e.target.closest(".grip");
    if (!grip || e.button > 0) return;
    const row = grip.closest(".fileline"), list = row.parentElement;
    const rows = rowsOf(list), from = rows.indexOf(row);
    if (rows.length < 2) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const rects = rows.map((r) => r.getBoundingClientRect());
    const step = rects[1].top - rects[0].top, startY = e.clientY;
    const minDy = rects[0].top - rects[from].top, maxDy = rects[rows.length - 1].top - rects[from].top;
    let to = from;
    row.classList.add("dragging");
    rows.forEach((r) => { if (r !== row) r.style.transition = "transform .25s var(--quint)"; });
    document.body.classList.add("reordering");
    const place = (dy) => {
      row.style.transform = "translateY(" + dy + "px)";
      to = Math.max(0, Math.min(rows.length - 1, Math.round((rects[from].top + dy - rects[0].top) / step)));
      rows.forEach((r, i) => {
        if (r === row) return;
        let shift = 0;
        if (from < to && i > from && i <= to) shift = -step;
        if (from > to && i >= to && i < from) shift = step;
        r.style.transform = shift ? "translateY(" + shift + "px)" : "";
      });
    };
    const move = (ev) => place(Math.max(minDy, Math.min(maxDy, ev.clientY - startY)));
    const finish = (commit) => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", up);
      grip.removeEventListener("pointercancel", cancel);
      document.removeEventListener("keydown", esc, true);
      const target = commit ? to : from;
      row.style.transition = "transform .2s var(--quint)";
      row.style.transform = "translateY(" + (target - from) * step + "px)";
      if (!commit) rows.forEach((r) => { r.style.transform = ""; });
      setTimeout(() => {
        rows.forEach((r) => { r.style.transition = ""; r.style.transform = ""; });
        row.classList.remove("dragging"); document.body.classList.remove("reordering");
        if (commit && target !== from) {
          const others = rows.filter((r) => r !== row);
          list.insertBefore(row, others[target] || null);
          commitOrder(list);
          live.textContent = "Moved " + rowName(row) + " to position " + (target + 1) + " of " + rows.length + ".";
        }
        try { grip.releasePointerCapture(e.pointerId); } catch (_) { /* already released */ }
      }, reduce() ? 0 : 210);
    };
    const up = () => finish(true), cancel = () => finish(false);
    const esc = (ev) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); finish(false); } };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up);
    grip.addEventListener("pointercancel", cancel);
    document.addEventListener("keydown", esc, true);
  });

  /* keyboard reorder */
  let lifted = null, moving = false;
  function flip(rows, change) {
    const before = new Map(rows.map((r) => [r, r.getBoundingClientRect().top]));
    change();
    rows.forEach((r) => {
      const dy = before.get(r) - r.getBoundingClientRect().top;
      if (!dy || reduce()) return;
      r.style.transition = "none"; r.style.transform = "translateY(" + dy + "px)";
      void r.offsetWidth;
      r.style.transition = "transform .25s var(--quint)"; r.style.transform = "";
      setTimeout(() => { r.style.transition = ""; }, 280);
    });
  }
  main.addEventListener("keydown", (e) => {
    const grip = e.target.closest && e.target.closest(".grip");
    if (!grip) return;
    const row = grip.closest(".fileline"), list = row.parentElement;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (lifted && lifted.row !== row) { // another row was still lifted: drop it first
        lifted.row.classList.remove("lifted");
        const og = lifted.row.querySelector(".grip"); if (og) og.setAttribute("aria-pressed", "false");
        commitOrder(lifted.list); lifted = null;
      }
      if (!lifted) {
        lifted = { row, list, original: rowsOf(list) };
        row.classList.add("lifted"); grip.setAttribute("aria-pressed", "true");
        live.textContent = "Picked up " + rowName(row) + ", position " + (lifted.original.indexOf(row) + 1) + " of " + lifted.original.length + ". Use the arrow keys to move.";
      } else {
        row.classList.remove("lifted"); grip.setAttribute("aria-pressed", "false");
        commitOrder(list);
        live.textContent = "Dropped " + rowName(row) + " at position " + (rowsOf(list).indexOf(row) + 1) + " of " + rowsOf(list).length + ".";
        lifted = null;
      }
    } else if (lifted && lifted.row === row && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      const rows = rowsOf(list), i = rows.indexOf(row), j = i + (e.key === "ArrowUp" ? -1 : 1);
      if (j < 0 || j >= rows.length) return;
      moving = true;
      flip(rows, () => { list.insertBefore(row, e.key === "ArrowUp" ? rows[j] : rows[j].nextSibling); });
      grip.focus({ preventScroll: true }); moving = false;
      live.textContent = rowName(row) + ", position " + (j + 1) + " of " + rows.length + ".";
    } else if (lifted && lifted.row === row && e.key === "Escape") {
      e.preventDefault();
      const st = lifted; lifted = null; moving = true;
      flip(rowsOf(list), () => { st.original.forEach((r) => list.append(r)); });
      row.classList.remove("lifted"); grip.setAttribute("aria-pressed", "false");
      live.textContent = "Move cancelled. " + rowName(row) + " returned to position " + (st.original.indexOf(row) + 1) + ".";
      grip.focus({ preventScroll: true }); moving = false;
    }
  });
  main.addEventListener("focusout", (e) => {
    if (!lifted || !e.target.closest || !e.target.closest(".grip")) return;
    // Moving a focused row in the DOM blurs it for a moment; only drop if focus really went elsewhere.
    setTimeout(() => {
      if (!lifted || moving) return;
      const g = lifted.row.querySelector(".grip");
      if (document.activeElement === g) return;
      lifted.row.classList.remove("lifted"); if (g) g.setAttribute("aria-pressed", "false");
      commitOrder(lifted.list); lifted = null;
    }, 80);
  });

  window.Micro = { holdConfirm, celebrate };
})();
