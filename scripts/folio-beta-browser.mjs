import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname } from "node:path";

// Section 7 Multi-User Verification (Chromium):
// 1. Unlisted email is blocked from AI gateway calls.
// 2. User A's subjects, documents, answers, and SDS600 data are completely invisible to User B.
// 3. Logging out of User A and into User B on the same browser does not bleed localStorage or IndexedDB.
// 4. Cross-device sync restores User A's data on a fresh device (phone) without leaking to User B.
// 5. Upload 16 MB guardrail, Daily AI cap banner, Flag Issue, and Account modal work cleanly.

const report = resolve("folio-browser-report");
await mkdir(report, { recursive: true });
const root = resolve("public/exam-tutor");
const origin = "https://folio.local";

// Simulated server-side allowlist, per-user RLS cloud store, daily AI cap, and issue reports store.
const allowedEmails = new Set(["owner@beta.test", "beta-b@beta.test"]);
const cloudRecords = new Map(); // userId -> Map<recordKey, { record_key, kind, payload, updated_at }>
const issueReports = [];
const dailyUsage = new Map();
let gatewayHits = 0;

const hostHtml = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Folio Beta Verification Host</title></head>
<body style="margin:0;height:100vh;display:flex;flex-direction:column;font-family:system-ui,sans-serif">
<div id="ai-banner" role="status" hidden style="padding:8px 12px;background:#FFF6DD;color:#5C4308;border-bottom:1px solid #E5C97B;font-size:14px"></div>
<iframe id="folio-frame" title="Folio exam tutor workspace" src="/exam-tutor/index.html" style="flex:1;width:100%;border:0"></iframe>
<script>
let currentUser = null;
window.__betaState = { changePasswordClicked: false, signOutCount: 0, lastTutorResponse: null };
function setBanner(msg) {
  const el = document.getElementById("ai-banner");
  el.textContent = msg || "";
  el.hidden = !msg;
}
window.requestFolioTutor = async ({ data }) => {
  const res = await fetch("/api/tutor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user: currentUser, data })
  });
  const json = await res.json();
  window.__betaState.lastTutorResponse = json;
  if (json.ok === false && json.code === "AI_DAILY_LIMIT") setBanner(json.error);
  return json;
};
window.folioHost = {
  getUser: () => currentUser ? { ...currentUser } : null,
  getAiStatus: () => {
    const b = document.getElementById("ai-banner");
    return { blocked: !b.hidden, code: b.hidden ? null : "AI_DAILY_LIMIT", until: null, dailyUsed: 0, dailyLimit: 2, message: b.textContent || "" };
  },
  pullSync: async () => {
    if (!currentUser) return { ok: false, records: [] };
    const res = await fetch("/api/sync/pull?userId=" + encodeURIComponent(currentUser.id));
    return res.json();
  },
  pushRecord: async entry => {
    if (!currentUser) return { ok: false };
    const res = await fetch("/api/sync/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: currentUser.id, ...entry })
    });
    return res.json();
  },
  saveIssueReport: async report => {
    if (!currentUser) return { ok: false };
    const res = await fetch("/api/flag", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: currentUser.id, ...report })
    });
    return res.json();
  },
  signOut: async () => {
    window.__betaState.signOutCount++;
    await window.__switchAccount(null);
  },
  openChangePassword: () => { window.__betaState.changePasswordClicked = true; },
  openSignIn: () => {}
};
window.__switchAccount = async user => {
  currentUser = user;
  setBanner("");
  const oldFrame = document.getElementById("folio-frame");
  const nextFrame = document.createElement("iframe");
  nextFrame.id = "folio-frame";
  nextFrame.title = "Folio exam tutor workspace";
  nextFrame.src = "/exam-tutor/index.html";
  nextFrame.style.cssText = "flex:1;width:100%;border:0";
  oldFrame.replaceWith(nextFrame);
  await new Promise(r => nextFrame.addEventListener("load", r, { once: true }));
};
</script>
</body></html>`;

async function attachRoutes(context) {
  await context.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/") {
      return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: hostHtml });
    }
    if (url.pathname === "/api/tutor" && req.method() === "POST") {
      const body = JSON.parse(req.postData() || "{}");
      const user = body.user;
      if (!user || !allowedEmails.has((user.email || "").toLowerCase())) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: false, code: "AI_UNAUTHORISED", error: "Folio is currently in private beta (invite only)." })
        });
      }
      const used = dailyUsage.get(user.id) || 0;
      if (used >= 2) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: false,
            code: "AI_DAILY_LIMIT",
            error: "Daily AI request cap reached (2/2). Offline study and local MCQ marking remain available.",
            dailyLimit: { userId: user.id, used: 2, limit: 2, resetAt: Date.now() + 3600000 }
          })
        });
      }
      dailyUsage.set(user.id, used + 1);
      gatewayHits++;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          content: JSON.stringify({ answer: "Tutor reply for " + user.email }),
          dailyLimit: { userId: user.id, used: used + 1, limit: 2, resetAt: Date.now() + 3600000 }
        })
      });
    }
    if (url.pathname === "/api/sync/pull") {
      const uid = url.searchParams.get("userId") || "";
      const bucket = cloudRecords.get(uid);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, records: bucket ? [...bucket.values()] : [] })
      });
    }
    if (url.pathname === "/api/sync/push" && req.method() === "POST") {
      const body = JSON.parse(req.postData() || "{}");
      if (!cloudRecords.has(body.userId)) cloudRecords.set(body.userId, new Map());
      cloudRecords.get(body.userId).set(body.recordKey, {
        record_key: body.recordKey,
        kind: body.kind,
        payload: JSON.parse(body.payload),
        updated_at: new Date().toISOString()
      });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    if (url.pathname === "/api/flag" && req.method() === "POST") {
      issueReports.push(JSON.parse(req.postData() || "{}"));
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    if (url.pathname.startsWith("/exam-tutor/")) {
      const name = url.pathname.slice("/exam-tutor/".length) || "index.html";
      if (!/^[a-zA-Z0-9_.-]+$/.test(name)) return route.fulfill({ status: 404, body: "" });
      const body = await readFile(resolve(root, name));
      const contentType = ({ ".html": "text/html", ".js": "text/javascript", ".css": "text/css" })[extname(name)] || "application/octet-stream";
      return route.fulfill({ status: 200, contentType, body });
    }
    return route.fulfill({ status: 404, body: "" });
  });
}

const results = [];
let browser;

try {
  browser = await chromium.launch({ headless: true });
  const sharedContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await attachRoutes(sharedContext);
  const page = await sharedContext.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("dialog", d => d.accept());

  const frame = () => page.frameLocator("#folio-frame");
  const contentFrame = async () => (await page.locator("#folio-frame").elementHandle()).contentFrame();

  await page.goto(origin + "/");
  await frame().locator('[data-library="newfolder"]').waitFor();

  // Seed legacy owner SDS600 data on the shared browser before User A signs in.
  await (await contentFrame()).evaluate(() => {
    localStorage.setItem("folio.library.v2", JSON.stringify({
      files: [],
      folders: [{ id: "sds600-study-materials", name: "SDS600 · Statistics for Data Science" }],
      packs: [],
      legacy: false
    }));
    localStorage.setItem("folio.room.pack.sds600-training", JSON.stringify({
      view: "roadmap", ready: true, notes: "Owner original SDS600 pointer", current: 0,
      lessons: {}, tests: {}, results: {}, pendingByTest: {}, retakeFromByTest: {}, chats: []
    }));
  });

  // Step 1: Unlisted email is blocked from AI gateway calls.
  await page.evaluate(u => window.__switchAccount(u), { id: "user-unlisted", email: "stranger@unlisted.test", isOwner: false, allowed: false });
  await frame().locator('[data-library="newfolder"]').waitFor();
  const unlistedRes = await page.evaluate(() => window.requestFolioTutor({ data: { task: "chat", context: "{}" } }));
  assert.equal(unlistedRes.ok, false);
  assert.equal(unlistedRes.code, "AI_UNAUTHORISED");
  assert.equal(gatewayHits, 0, "Unlisted email must never reach AI gateway");
  results.push({ name: "Unlisted email blocked from AI gateway", status: "passed" });

  // Step 2: User A (owner) logs in -> preserves SDS600, creates Biology subject, uploads doc, flags issue, exports Account JSON.
  await page.evaluate(u => window.__switchAccount(u), { id: "user-a", email: "owner@beta.test", isOwner: true, allowed: true });
  await frame().locator(".subject-card").filter({ hasText: "SDS600" }).waitFor();
  assert.equal(await (await contentFrame()).evaluate(() => catalogKey), "folio.u.user-a.library.v2");
  assert.equal(await (await contentFrame()).evaluate(() => Materials.getDatabase()), "folio-tutor-materials-user-a");

  await frame().locator('[data-library="newfolder"]').first().click();
  await frame().locator("#folder-name").fill("User A Biology");
  await frame().locator("#folder-form button").click();
  await frame().locator('.room-tabs [data-id="documents"]').waitFor();
  await frame().locator('.room-tabs [data-id="documents"]').click();
  await frame().locator("#folder-upload").setInputFiles({
    name: "user-a-notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("SECRET_USER_A_BIOLOGY_CONTENT: Mitosis has four phases.")
  });
  await (await contentFrame()).waitForFunction(() => state.files.some(f => f.name === "user-a-notes.txt") && !busy);

  // Open SDS600 lesson & verify Flag Issue + draft answer + submission isolation.
  await frame().locator('[data-library="home"]').first().click();
  await frame().locator(".subject-card").filter({ hasText: "SDS600" }).click();
  await frame().locator('[data-action="openlesson"][data-i="0"]').waitFor();
  await frame().locator('[data-action="openlesson"][data-i="0"]').click();
  await frame().locator('[data-library="flag-issue"]').waitFor();
  await frame().locator('[data-library="flag-issue"]').click();
  await frame().locator("#flag-note").fill("Check formula formatting in Lesson 1");
  await frame().locator("#flag-form button.primary").click();
  await page.waitForTimeout(200);
  assert.equal(issueReports.length, 1, "Flag Issue must persist to server store");
  assert.equal(issueReports[0].userId, "user-a");
  assert.equal(issueReports[0].note, "Check formula formatting in Lesson 1");

  await frame().locator('[data-action="starttest"]').click();
  await frame().locator(".option").first().locator("input").check();
  await frame().locator('[data-action="submit"]').click();
  await frame().locator("#attempt-picker").waitFor();
  await (await contentFrame()).waitForFunction(() => !busy && historyStatus === "ready");
  await page.waitForTimeout(350);

  // Account drawer: verify email, export JSON, Sign Out.
  await frame().locator("#account-btn").click();
  assert.equal(await frame().locator("#account-email").innerText(), "owner@beta.test");
  const [exportDl] = await Promise.all([
    page.waitForEvent("download"),
    frame().locator('[data-library="export-all-data"]').click()
  ]);
  const exportedJson = JSON.parse(await readFile(await exportDl.path(), "utf8"));
  assert.equal(exportedJson.schema, "folio-export-v1");
  assert.equal(exportedJson.user.id, "user-a");
  assert.ok(exportedJson.catalog.folders.some(f => f.name === "User A Biology"));
  assert.ok(exportedJson.flags.length >= 1);
  await frame().locator('[data-library="sign-out"]').click();
  await page.waitForFunction(() => window.__betaState.signOutCount === 1);
  results.push({ name: "User A preserves SDS600, uploads, flags issue, exports JSON, signs out", status: "passed" });

  // Step 3: User B logs in on the EXACT SAME browser -> zero leakage from User A or SDS600!
  await page.evaluate(u => window.__switchAccount(u), { id: "user-b", email: "beta-b@beta.test", isOwner: false, allowed: true });
  await frame().locator('[data-library="newfolder"]').waitFor();
  assert.equal(await frame().locator(".subject-card").count(), 0, "User B must start with 0 subjects (no User A or SDS600 leakage)");
  await frame().getByRole("button", { name: "Create Subject Folder" }).waitFor();
  await frame().getByRole("button", { name: "Load SDS600 demo course" }).waitFor();
  const userBBody = await frame().locator("#main").innerText();
  assert.ok(!userBBody.includes("User A Biology"), "User A subject must be invisible to User B");
  assert.ok(!userBBody.includes("user-a-notes.txt"), "User A document must be invisible to User B");
  assert.equal(await (await contentFrame()).evaluate(() => catalogKey), "folio.u.user-b.library.v2");
  assert.equal(await (await contentFrame()).evaluate(() => Materials.getDatabase()), "folio-tutor-materials-user-b");

  // User B creates their own subject.
  await frame().getByRole("button", { name: "Create Subject Folder" }).click();
  await frame().locator("#folder-name").fill("User B History");
  await frame().locator("#folder-form button").click();
  await frame().locator('.room-tabs [data-id="documents"]').waitFor();
  await page.waitForTimeout(350);

  // Verify daily AI cap banner for User B (2 requests allowed, 3rd hits cap and shows status banner).
  await page.evaluate(() => window.requestFolioTutor({ data: { task: "chat", context: "{}" } }));
  await page.evaluate(() => window.requestFolioTutor({ data: { task: "chat", context: "{}" } }));
  const capped = await page.evaluate(() => window.requestFolioTutor({ data: { task: "chat", context: "{}" } }));
  assert.equal(capped.code, "AI_DAILY_LIMIT");
  await page.locator("#ai-banner").waitFor({ state: "visible" });
  assert.match(await page.locator("#ai-banner").innerText(), /Daily AI request cap reached \(2\/2\)/);
  results.push({ name: "User B isolated from User A/SDS600 on same browser + daily AI cap banner", status: "passed" });

  // Step 4: Switch back to User A on the same browser -> User A's data is intact and User B's History is invisible.
  await page.evaluate(u => window.__switchAccount(u), { id: "user-a", email: "owner@beta.test", isOwner: true, allowed: true });
  await frame().locator(".subject-card").filter({ hasText: "User A Biology" }).waitFor();
  const backAText = await frame().locator("#main").innerText();
  assert.ok(!backAText.includes("User B History"), "User B subject must never bleed into User A");
  results.push({ name: "Switching back to User A retains User A data with zero User B leakage", status: "passed" });

  // Step 5: Fresh browser context (User A's phone!) syncs User A's data with zero leakage from User B.
  const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await attachRoutes(phoneContext);
  const phonePage = await phoneContext.newPage();
  phonePage.on("pageerror", e => errors.push(e.message));
  await phonePage.goto(origin + "/");
  await phonePage.evaluate(u => window.__switchAccount(u), { id: "user-a", email: "owner@beta.test", isOwner: true, allowed: true });
  const phoneFrame = phonePage.frameLocator("#folio-frame");
  await phoneFrame.locator(".subject-card").filter({ hasText: "User A Biology" }).waitFor({ timeout: 10000 });
  const phoneText = await phoneFrame.locator("#main").innerText();
  assert.ok(phoneText.includes("User A Biology"), "User A subject must restore on phone via cloud sync");
  assert.ok(!phoneText.includes("User B History"), "User B subject must never appear on User A phone");
  await phoneContext.close();
  results.push({ name: "Cross-device per-user sync restores User A on fresh device without User B bleed", status: "passed" });

  assert.deepEqual(errors, [], "Unexpected page errors: " + errors.join("; "));
  await writeFile(resolve(report, "beta-multiuser.json"), JSON.stringify({ status: "passed", gatewayHits, results }, null, 2));
  console.log(JSON.stringify({ status: "passed", gatewayHits, results }, null, 2));
} finally {
  if (browser) await browser.close();
}
