import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const dir=resolve("folio-release"), report=resolve("folio-browser-report");
await mkdir(report,{recursive:true});
const url=pathToFileURL(resolve(dir,"Folio_SDS600_Offline.html")).href;
const html=await readFile(new URL(url),"utf8");
assert.ok(html.includes("SDS600Expanded") && html.includes("folio-draft-v1") && html.includes("#1F3864"));
assert.ok(!/<script[^>]+src=|<link[^>]+rel="stylesheet"/i.test(html),"External script or stylesheet");
const browser=await chromium.launch({headless:true});
const results=[], errors=[], requests=[];
let startup=null;
const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1440,height:1000}});
await context.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort();});
const page=await context.newPage();
page.on("pageerror",e=>errors.push(e.message));
page.on("dialog",d=>d.accept());
const click=sel=>page.locator(sel).first().click();
const visible=sel=>page.locator(sel).first().waitFor({state:"visible"});
const room=async id=>{
 if(id==="sds600-training") return click('.subject-card[data-library="folder"][data-id="sds600-study-materials"]');
 await click('.subject-card[data-library="folder"][data-id="sds600-study-materials"]');
 await visible('[aria-label="SDS600 study folder"]');
 if(id!=="sds600-mode-mcq") await click('[aria-label="SDS600 study folder"] summary');
 await click('[data-library="pack"][data-id="'+id+'"]');
};
const roadmap=async()=>{await click('[data-nav="roadmap"]');await visible('[data-action="openlesson"]');};
const step=async(name,fn)=>{try{await fn();results.push({name,status:"passed"});console.log("PASS "+name);}catch(e){results.push({name,status:"failed",error:String(e)});throw e;}};
const download=async(sel)=>{const [d]=await Promise.all([page.waitForEvent("download"),click(sel)]);return readFile(await d.path(),"utf8");};
const input=()=>page.locator('textarea[data-key]');
const original="  Original answer\n    indented line\n";
try{
 await step("Open self-contained HTML file with network disabled",async()=>{
  const started=performance.now();
  await page.goto(url);
  await visible('[data-library="newfolder"]');
  const libraryReadyMs=performance.now()-started;
  assert.equal(await page.locator(".subject-card").count(),0,"Fresh library must not create a statistics subject");
  assert.equal(await page.evaluate(()=>catalog.folders.length),0);
  assert.equal(await page.evaluate(()=>legacyReady()),false,"Fresh universal library must not execute the archive");
  await page.getByText("Recover a previous built-in course",{exact:true}).click();
  await click('[data-library="open-legacy-archive"]');
  await visible('[aria-label="SDS600 study folder"]');
  await click('[data-library="home"]');
  await visible('.subject-card[data-library="folder"][data-id="sds600-study-materials"]');
  await room("sds600-v2");await visible('[data-action="openlesson"]');
  assert.equal(await page.locator('[data-action="openlesson"]').count(),14);
  startup=await page.evaluate(()=>{
    const nav=performance.getEntriesByType("navigation")[0];
    return {domContentLoadedMs:nav?.domContentLoadedEventEnd??null,
      loadEventMs:nav?.loadEventEnd??null,
      jsHeapUsedBytes:performance.memory?.usedJSHeapSize??null};
  });
  startup.libraryReadyMs=libraryReadyMs;
  startup.firstRoadmapReadyMs=performance.now()-started;
 });
 await step("Compressed archive preserves all original source bytes",async()=>{
  for(const name of ["sds600-v2.js","sds600-memo.js","sds600-modes.js"]){
    const original=await readFile(new URL("../public/exam-tutor/"+name,import.meta.url),"utf8");
    const embedded=page.locator('script[data-legacy="'+name+'"]');
    assert.equal(await embedded.getAttribute("data-encoding"),"gzip-base64");
    const decoded=await embedded.evaluate(el=>decodeEmbeddedArchive(el));
    assert.equal(decoded,original,"Embedded archive source changed: "+name);
  }
 });
 await step("Open all fourteen lessons and assessments",async()=>{
 for(let i=0;i<14;i++){
 await click('[data-action="openlesson"][data-i="'+i+'"]');await visible('[data-action="starttest"]');
 assert.ok(await page.locator(".prose section").count()>=8);
 if(i===2){await visible("math");await page.screenshot({path:resolve(report,"desktop-variance.png"),fullPage:true});}
 await click('[data-action="starttest"]');await visible('textarea[data-key]');assert.ok(await page.locator("[data-key]").count()>=3);
 await click('[data-library="tab"][data-id="teach"]');await roadmap();
 }
 });
 await step("Open both 100-mark mock examinations",async()=>{
 for(let i=0;i<2;i++){await click('[data-library="mock-paper"][data-index="'+i+'"]');await visible(".testhead");assert.match(await page.locator(".testhead").innerText(),/100 marks/);await click('[data-library="tab"][data-id="teach"]');await roadmap();}
 });
 await step("Independent answers, refresh and room switching",async()=>{
 await click('[data-action="openlesson"][data-i="0"]');await click('[data-action="starttest"]');await visible('textarea[data-key]');
 await input().nth(0).fill(original);await input().nth(1).fill("Second answer");assert.equal(await input().nth(0).inputValue(),original);
 await page.reload();await visible('textarea[data-key]');assert.equal(await input().nth(0).inputValue(),original);
 await click('[data-library="tab"][data-id="documents"]');await click('[data-library="tab"][data-id="assessments"]');await visible('textarea[data-key]');assert.equal(await input().nth(0).inputValue(),original);
 await click('[data-library="home"]');await room("sds600");await visible('[data-action="openlesson"]');await click('[data-action="openlesson"][data-i="0"]');await click('[data-action="starttest"]');await visible('textarea[data-key]');await input().first().fill("Legacy draft");
 await click('[data-library="home"]');await room("sds600-v2");await click('[data-library="tab"][data-id="assessments"]');await visible('textarea[data-key]');assert.equal(await input().first().inputValue(),original);
 await click('[data-library="home"]');await room("sds600");await click('[data-library="tab"][data-id="assessments"]');await visible('textarea[data-key]');assert.equal(await input().first().inputValue(),"Legacy draft");
 await click('[data-library="home"]');await room("sds600-v2");await click('[data-library="tab"][data-id="assessments"]');await visible('textarea[data-key]');
 });
 await step("Ordinary typing preserves progress controls and immediate answer persistence",async()=>{
   const r=await page.evaluate(()=>{
     const field=document.querySelector("textarea[data-key]"),original=field.value;
     const nav=document.querySelector("#questionlinks"),first=nav.querySelector("button");
     const key=draftPrefix(currentTest())+field.dataset.key;
     const prior=localStorage.getItem(key);
     let stable=false,saved=false,changed=false;
     try{
       // Existing nonblank answer stays answered across ordinary text edits.
       field.value=original+"edited";
       field.dispatchEvent(new Event("input",{bubbles:true}));
       stable=first===nav.querySelector("button");
       saved=JSON.parse(localStorage.getItem(key))===field.value;
       field.value="";
       field.dispatchEvent(new Event("input",{bubbles:true}));
       changed=first!==nav.querySelector("button");
     }finally{
       field.value=original;
       field.dispatchEvent(new Event("input",{bubbles:true}));
       if(prior===null)localStorage.removeItem(key);
       else localStorage.setItem(key,prior);
     }
     return {stable,saved,changed};
   });
   assert.deepEqual(r,{stable:true,saved:true,changed:true});
 });
 await step("Browser quota failure preserves drafts and workspace metadata across rooms",async()=>{
  const keys=await page.evaluate(()=>{
    const t=currentTest(),first=document.querySelector('textarea[data-key]');
    const key=draftPrefix(t)+first.dataset.key;
    const scope=sessionKey;
    const originalSet=Storage.prototype.setItem;
    window.quotaTest={key,scope,originalSet,blocked:new Set([key,scope]),notes:state.notes};
    Storage.prototype.setItem=function(k,v){
      if(window.quotaTest.blocked.has(k))throw new DOMException("Injected quota failure","QuotaExceededError");
      return originalSet.call(this,k,v);
    };
    return {key,scope};
  });
  const unsaved="  quota-protected answer\n    exact indentation\n";
  await input().first().fill(unsaved);
  await input().nth(1).fill("Second answer");
  assert.match(await page.locator("#saved").innerText(),/Save failed/);
  await page.evaluate(()=>{state.notes="Unsaved workspace metadata";save();});
  const prior=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).notes,keys.scope);
  assert.notEqual(prior,"Unsaved workspace metadata");
  const downloaded=JSON.parse(await download('[data-library="download-draft"]'));
  assert.ok(Object.values(downloaded.answers).includes(unsaved));
  await click('[data-library="home"]');await room("sds600");
  await click('[data-library="tab"][data-id="assessments"]');await visible('textarea[data-key]');
  await input().first().fill("Legacy draft");
  assert.match(await page.locator("#saved").innerText(),/Save failed/);
  await click('[data-library="home"]');await room("sds600-v2");
  await click('[data-library="tab"][data-id="assessments"]');await visible('textarea[data-key]');
  assert.equal(await input().first().inputValue(),unsaved);
  assert.equal(await page.evaluate(()=>state.notes),"Unsaved workspace metadata");
  assert.match(await page.locator("#saved").innerText(),/Save failed/);
  await page.evaluate(()=>{Storage.prototype.setItem=window.quotaTest.originalSet;save();});
  assert.match(await page.locator("#saved").innerText(),/Save failed/);
  await input().first().fill(unsaved+"recovered");
  await input().first().fill(unsaved);
  await page.waitForFunction(()=>/saved on this device/i.test(document.querySelector("#saved").textContent));
  await page.reload();await visible('textarea[data-key]');
  assert.equal(await input().first().inputValue(),unsaved);
  assert.equal(await page.evaluate(()=>state.notes),"Unsaved workspace metadata");
  // Restore the earlier fixture for the existing backup and submission checks.
  await input().first().fill(original);
  await page.evaluate(n=>{state.notes=n;save();},prior);
 });
 let backup, frozen;
 await step("Download backup, restore exact content, clipboard fallback",async()=>{
 backup=await download('[data-library="download-draft"]');const parsed=JSON.parse(backup);assert.ok(Object.values(parsed.answers).includes(original));
 await input().first().fill("Temporary edit");
 const beforeInvalid=JSON.parse(await download('[data-library="download-draft"]'));
 const incomplete=JSON.parse(backup);
 delete incomplete.answers[Object.keys(incomplete.answers)[0]];
 await page.locator("#restore-draft").setInputFiles({name:"incomplete.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(incomplete))});
 await page.getByRole("alert").filter({hasText:"missing or unknown answers"}).waitFor();
 assert.deepEqual(JSON.parse(await download('[data-library="download-draft"]')),beforeInvalid);
 const extra=JSON.parse(backup);extra.answers.unrecognised="unexpected";
 await page.locator("#restore-draft").setInputFiles({name:"extra.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(extra))});
 await page.getByRole("alert").filter({hasText:"missing or unknown answers"}).waitFor();
 assert.deepEqual(JSON.parse(await download('[data-library="download-draft"]')),beforeInvalid);
 await page.locator("#restore-draft").setInputFiles({name:"backup.json",mimeType:"application/json",buffer:Buffer.from(backup)});
 await page.waitForFunction(v=>document.querySelector("textarea[data-key]")?.value===v,original);
 await click('[data-action="backup"]');
 if(await page.locator("#drawer").isVisible()){assert.ok((await page.locator("#transcript textarea").inputValue()).includes(original));await click('[data-action="close"]');}
 });
 await step("Partial submission, frozen export and external feedback",async()=>{
 await click('[data-action="submit"]');await visible("#attempt-picker");
 frozen=JSON.parse(await download('[data-library="export-attempt"]'));assert.ok(Object.values(frozen.answers).includes(original));
 assert.ok(frozen.result.rows.some(r=>r.earned===null),"Written answers must remain pending");
 const statusBefore=await page.evaluate(()=>courseProgress().rows.get("lesson-0").status);
 assert.ok(["partial","pending"].includes(statusBefore));
 await click('[data-library="tab"][data-id="roadmap"]');
 await visible('[data-assessment-status="lesson-0"]');
 assert.match(await page.locator('[data-assessment-status="lesson-0"]').innerText(),/Partially marked|Awaiting marking/);
 await click('[data-library="tab"][data-id="overview"]');
 await page.getByText("1 / 14 Lesson assessments submitted",{exact:true}).waitFor();
 await click('[data-library="tab"][data-id="results"]');await visible("#attempt-picker");
 const rows=frozen.result.rows.map(r=>({key:r.key,earned:r.earned??0,feedback:"Test feedback",model:"Test model"}));
 await page.locator("#import-feedback").setInputFiles({name:"feedback.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({schema:"folio-feedback-v1",attemptId:frozen.id,rows,strengths:[],weaknesses:[],priorities:[],worked:""}))});
 await page.waitForFunction(()=>document.querySelector(".review")?.textContent.includes("Test feedback"));
 const after=JSON.parse(await download('[data-library="export-attempt"]'));assert.deepEqual(after.answers,frozen.answers);
 assert.equal(await page.evaluate(()=>courseProgress().rows.get("lesson-0").status),"full");
 await click('[data-library="tab"][data-id="roadmap"]');await visible('[data-assessment-status="lesson-0"]');
 assert.equal(await page.locator('[data-assessment-status="lesson-0"]').innerText(),"Fully marked");
 await click('[data-library="tab"][data-id="results"]');await visible("#attempt-picker");
 const txt=await download('[data-library="export-marking-text"]');assert.ok(txt.includes(original));
 });
 await step("Retake and preserve previous submission",async()=>{
 await click('[data-library="retake"]');await visible('textarea[data-key]');await input().first().fill("Retake draft");await click('[data-action="submit"]');await visible("#attempt-picker");
 assert.ok(await page.locator("#attempt-picker option").count()>=2);
 const cumulative=()=>page.locator(".caption").filter({hasText:"Cumulative marked points (latest graded submission per assessment)"}).innerText();
 const latestSummary=await cumulative();
 await page.locator("#attempt-picker").selectOption(frozen.id);const prior=JSON.parse(await download('[data-library="export-attempt"]'));assert.deepEqual(prior.answers,frozen.answers);
 const historicalRows=prior.result.rows.map(r=>({key:r.key,earned:r.earned??0,feedback:"Historical feedback correction",model:"Historical model"}));
 await page.locator("#import-feedback").setInputFiles({name:"historical-feedback.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({schema:"folio-feedback-v1",attemptId:prior.id,rows:historicalRows}))});
 await page.waitForFunction(()=>document.querySelector(".review")?.textContent.includes("Historical feedback correction"));
 assert.equal(await cumulative(),latestSummary);
 const historicalBeforeReload=JSON.parse(await download('[data-library="export-attempt"]'));
 const memoBefore=await page.evaluate(()=>{
   const a=attemptRows.find(x=>x.id===state.selectedAttempt)||attemptRows[0];
   return leaves(a.test).map(q=>bundledMemo(a.test,q.key));
 });
 assert.ok(memoBefore.some(x=>typeof x==="string"&&x.length>0),"Historical assessment must resolve its bundled memorandum");
 await page.reload();await visible("#attempt-picker");
 await page.waitForFunction(()=>document.querySelector(".review")?.textContent.includes("Historical feedback correction"));
 assert.equal(await page.evaluate(()=>legacyReady()),true);
 const memoAfter=await page.evaluate(()=>{
   const a=attemptRows.find(x=>x.id===state.selectedAttempt)||attemptRows[0];
   return leaves(a.test).map(q=>bundledMemo(a.test,q.key));
 });
 assert.deepEqual(memoAfter,memoBefore);
 const historicalAfterReload=JSON.parse(await download('[data-library="export-attempt"]'));
 assert.equal(historicalAfterReload.id,historicalBeforeReload.id);
 assert.deepEqual(historicalAfterReload.result,historicalBeforeReload.result);
 assert.deepEqual(historicalAfterReload.answers,historicalBeforeReload.answers);
 assert.equal(await cumulative(),latestSummary);
 const archivedFeedback=JSON.parse(await download('[data-library="export-attempt"]'));
 assert.deepEqual(archivedFeedback.answers,frozen.answers);
 await click('[data-library="next-lesson"]');await visible('[data-action="starttest"]');
 });
 await step("Academic theme at desktop and mobile widths",async()=>{
 const header=await page.locator(".folio-header").evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(header,"rgb(31, 56, 100)");
 const bg=await page.locator("body").evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(bg,"rgb(255, 255, 255)");
 const ink=await page.locator("body").evaluate(e=>getComputedStyle(e).color);assert.equal(ink,"rgb(22, 27, 51)");
 const h1=await page.locator(".hero h1").first().evaluate(e=>getComputedStyle(e).color);assert.equal(h1,"rgb(31, 56, 100)");
 const primary=await page.locator(".btn.primary").first().evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(primary,"rgb(19, 113, 190)");
 await page.screenshot({path:resolve(report,"desktop-lesson.png"),fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:resolve(report,"mobile-lesson.png"),fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Mobile overflow");
 await click('[data-action="starttest"]');await visible("textarea[data-key]");await page.screenshot({path:resolve(report,"mobile-assessment.png"),fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Mobile assessment overflow");
 const meterFill=await page.locator("#meter span").evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(meterFill,"rgb(27, 127, 75)");
 });
 await step("Narrow screen question navigation, skip link and drawer keyboard recovery",async()=>{
  const before=await page.evaluate(()=>({hash:location.hash,scope:sessionKey}));
  await page.locator('a.skip').focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(()=>document.activeElement.id),"main");
  assert.deepEqual(await page.evaluate(()=>({hash:location.hash,scope:sessionKey})),before);
  const summary=page.locator(".question-navigation summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  const jump=page.locator("#questionlinks button").first();
  await jump.focus();
  await page.keyboard.press("Enter");
  assert.ok(await page.evaluate(()=>document.activeElement.matches('textarea[data-key],input[data-key]')));
  await page.evaluate(()=>{
    const opener=document.querySelector('.room-tabs [aria-current="page"]');
    opener.focus();
    modal("Long title "+"X".repeat(200),'<p>'+"Y".repeat(500)+'</p><textarea aria-label="Test backup" readonly></textarea>');
  });
  await visible("#drawer");
  for(const width of [320,360,768,1280]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Page overflow at "+width);
    assert.ok(await page.locator("#drawer").evaluate(el=>el.scrollWidth<=el.clientWidth+2),"Drawer overflow at "+width);
    assert.ok(await page.locator('#drawer [data-action="close"]').evaluate(el=>el.getBoundingClientRect().height>=44));
  }
  await page.keyboard.press("Escape");
  await page.locator("#drawer").waitFor({state:"hidden"});
  await page.waitForFunction(()=>drawerOpener===null);
  assert.ok(await page.evaluate(()=>document.activeElement.matches('.room-tabs [aria-current="page"]')));
  await page.evaluate(()=>{
    const h=document.querySelector(".hero h1")||document.querySelector(".room-head h1");
    window.qaOriginalHeading=h.textContent;
    h.textContent="X".repeat(200);
    const wrap=document.createElement("div");
    wrap.id="qa-wide-table";
    wrap.innerHTML=table([["Wide column ".repeat(12),"Column two"],["Z".repeat(500),"Value"]]);
    document.querySelector("#main").append(wrap);
  });
  // Native close returns before the queued close event. A learner moving
  // focus in that interval must not be sent back to the previous opener.
  const keptFocus=await page.evaluate(async()=>{
    const opener=document.querySelector('.room-tabs [aria-current="page"]');
    const target=document.querySelector("#qa-wide-table .scrollbox");
    opener.focus();
    modal("Focus recovery test",'<p>Close and continue reading.</p>');
    const drawer=document.querySelector("#drawer");
    const closed=new Promise(resolve=>drawer.addEventListener("close",resolve,{once:true}));
    drawer.close();
    target.focus({preventScroll:true});
    if(document.activeElement!==target)throw Error("Could not focus the table after closing the dialog");
    await closed;
    return document.activeElement===target && drawerOpener===null;
  });
  assert.equal(keptFocus,true,"Delayed dialog close must not steal table focus");
  for(const width of [320,360,768,1280]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"Long content overflow at "+width);
    const tableRegion=page.locator("#qa-wide-table .scrollbox");
    await tableRegion.focus();
    assert.ok(await tableRegion.evaluate(el=>document.activeElement===el));
    assert.ok(await tableRegion.evaluate(el=>el.scrollWidth>el.clientWidth),"Expected local table scroll");
  }
  await page.evaluate(()=>{
    document.querySelector("#qa-wide-table").remove();
    const h=document.querySelector(".hero h1")||document.querySelector(".room-head h1");
    h.textContent=window.qaOriginalHeading;
    delete window.qaOriginalHeading;
  });
  await page.setViewportSize({width:360,height:844});
  assert.ok(await page.locator(".room-tabs button").first().evaluate(el=>el.getBoundingClientRect().height>=44));
  await page.screenshot({path:resolve(report,"mobile-360-accessibility.png"),fullPage:true});
 });
 await step("One SDS600 folder, mandatory MCQs and local marks",async()=>{
 await page.setViewportSize({width:1440,height:1000});
 await click('[data-library="home"]');
 // Hash navigation renders asynchronously. Wait for the library itself before
 // counting cards; the assertion still requires exactly one SDS600 entry.
 await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
 await visible('.subject-card[data-library="folder"][data-id="sds600-study-materials"]');
 assert.equal(await page.locator('.subject-card[data-id^="sds600"]').count(),1);
 assert.equal(await page.locator('[data-id="regression"]').count(),0,"Sample course must not be a separate homepage entry");
 assert.equal(await page.getByRole("heading",{name:"Your subject folders",exact:true}).count(),1);
 assert.equal(await page.getByRole("heading",{name:"My Learning Library",exact:true}).count(),1);
 assert.equal(await page.getByRole("heading",{name:"Offline study packs",exact:true}).count(),0);
 await page.screenshot({path:resolve(report,"subject-folders-home.png"),fullPage:true});
 await room("sds600-training");
 await roadmap();
 for(let i=0;i<14;i++){
  await click('[data-action="openlesson"][data-i="'+i+'"]');
  await click('[data-action="starttest"]');
  await visible('input[type=radio][data-key]');
  const counts=await page.locator('fieldset.choices').evaluateAll(fs=>fs.map(f=>f.querySelectorAll('input').length));
  assert.ok(counts.length>=8 && counts.every(n=>n>=4));
  await click('[data-library="tab"][data-id="teach"]');await roadmap();
 }
 await click('[data-action="openlesson"][data-i="0"]');await click('[data-action="starttest"]');
 await visible('input[type=radio][data-key]');
 const choices=page.locator('fieldset.choices').first().locator('input');await choices.nth(0).check();
 await page.reload();await visible('input[type=radio][data-key]');assert.ok(await page.locator('fieldset.choices').first().locator('input').nth(0).isChecked());
 await click('[data-action="submit"]');await visible('#attempt-picker');
 const at=JSON.parse(await download('[data-library="export-attempt"]'));
 assert.ok(at.result.rows.every(r=>r.earned!==null));
 assert.ok(at.result.rows.some(r=>typeof r.model==="string" && r.model.length>0));
 // The answered MCQ's conflicting score is within its allocation, so only
 // objective integrity (not general score validation) can reject it.
 const key=Object.keys(at.answers).find(k=>typeof at.answers[k]==="string" && at.answers[k].trim());
 assert.ok(key);
 const question=at.test.questions.flatMap(q=>(q.parts||[q]).map(p=>({...p,key:q.parts?q.id+"."+p.id:q.id}))).find(p=>p.key===key);
 assert.ok(question && question.marks>0);
 const conflicting=at.result.rows.map(r=>({key:r.key,earned:r.key===key?(r.earned===0?question.marks:0):r.earned,feedback:"Conflicting score",model:"External model"}));
 await page.locator("#import-feedback").setInputFiles({name:"conflicting-feedback.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({schema:"folio-feedback-v1",attemptId:at.id,rows:conflicting}))});
 await page.getByRole("alert").filter({hasText:"conflicts with a protected mark"}).waitFor();
 const unchanged=JSON.parse(await download('[data-library="export-attempt"]'));
 assert.deepEqual(unchanged.result,at.result);
 assert.deepEqual(unchanged.answers,at.answers);
 await click('[data-library="tab"][data-id="documents"]');await visible('#sds-upload');
 await page.locator('#sds-upload').setInputFiles({name:"SDS600 test note.txt",mimeType:"text/plain",buffer:Buffer.from("Sample variance uses n-1.")});
 await visible('.reader-name');
 await click('[data-library="pack"][data-id="sds600-mode-mcq"]');
 await click('[data-library="tab"][data-id="documents"]');await visible('.reader-name');assert.match(await page.locator('.reader-name').innerText(),/SDS600 test note/);
 });
 await step("Create, rename, upload to, and reopen an independent subject folder",async()=>{
  await click('[data-library="home"]');
  await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
  await click('[data-library="newfolder"]');await visible('#folder-name');
  await page.locator('#folder-name').fill('Browser acceptance subject');
  await click('#folder-form button');
  await page.waitForFunction(()=>new URLSearchParams(location.hash.slice(1)).get('kind')==='folder');
  const params=()=>new URLSearchParams(new URL(page.url()).hash.slice(1));
  const folderId=params().get('id');
  assert.ok(folderId);
  await page.getByRole("heading",{name:"Browser acceptance subject",exact:true}).first().waitFor();
  assert.equal(await page.locator('.room-head h1').innerText(),'Browser acceptance subject');
  assert.deepEqual(await page.locator('.room-tabs button').allTextContents(),['Overview','Chat','Documents','Roadmap','Teach','Assessments','Results','Mock Exams','Revision']);
  await click('[data-library="renamefolder"]');await visible('#folder-name');
  await page.locator('#folder-name').fill('Renamed acceptance subject');
  await click('#folder-form button');
  assert.equal(params().get('id'),folderId,'Renaming must preserve the stable subject identifier');
  assert.equal(await page.locator('.room-head h1').innerText(),'Renamed acceptance subject');
  await click('[data-library="tab"][data-id="documents"]');await visible('#folder-upload');
  await page.locator('#folder-upload').setInputFiles({name:'subject source.txt',mimeType:'text/plain',buffer:Buffer.from('A subject-specific source note.')});
  await visible('.reader-name');assert.match(await page.locator('.reader-name').innerText(),/subject source/);
  await page.reload();await visible('.reader-name');assert.match(await page.locator('.reader-name').innerText(),/subject source/);
  assert.equal(params().get('id'),folderId);
  await click('[data-library="home"]');
  await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
  assert.equal(await page.locator('.subject-card[data-id="'+folderId+'"]').count(),1);
 });
 await step("Corrupt workspace remains protected across reload, retry and navigation",async()=>{
  const folder=await page.evaluate(()=>JSON.parse(localStorage.getItem("folio.library.v2")).folders.find(f=>f.name==="Renamed acceptance subject"));
  const key="folio.room.folder."+folder.id;
  const selector='.subject-card[data-id="'+folder.id+'"]';
  const original=await page.evaluate(k=>localStorage.getItem(k),key);
  assert.ok(original);
  const corrupt='  {"notes":"preserve this exact text"';
  await page.evaluate(({key,corrupt})=>localStorage.setItem(key,corrupt),{key,corrupt});
  await click(selector);
  await visible('[data-library="retry-restore"]');
  assert.match(await page.locator("#saved").innerText(),/Restore failed/);
  assert.equal(await download('[data-library="export-unreadable-workspace"]'),corrupt);
  await click('[data-library="retry-restore"]');
  await visible('[data-library="retry-restore"]');
  await page.reload();await visible('[data-library="retry-restore"]');
  await click('[data-library="home"]');
  await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),corrupt);
  await room("sds600-training");await visible('[aria-label="SDS600 study folder"]');
  await click('[data-library="home"]');
  await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
  await page.evaluate(k=>localStorage.setItem(k,'{"tests":null}'),key);
  await click(selector);await visible('[data-library="retry-restore"]');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),'{"tests":null}');
  // Simulate an external repair. The UI retry must load it without discarding it.
  await page.evaluate(({key,original})=>localStorage.setItem(key,original),{key,original});
  await click('[data-library="retry-restore"]');
  await visible('.room-head h1');
  assert.equal(await page.locator('.room-head h1').innerText(),'Renamed acceptance subject');
  assert.equal(await page.locator('[data-library="retry-restore"]').count(),0);
  await click('[data-library="home"]');
  await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
  assert.ok(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key));
 });
 await step("Corrupt built-in pack is not automatically overwritten",async()=>{
  const key="folio.room.pack.sds600-training";
  const original=await page.evaluate(k=>localStorage.getItem(k),key);
  assert.ok(original);
  const corrupt='{"plan":{"lessons":null}}';
  await page.evaluate(({key,corrupt})=>localStorage.setItem(key,corrupt),{key,corrupt});
  await room("sds600-training");await visible('[data-library="retry-restore"]');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),corrupt);
  await click('[data-library="home"]');
  await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),corrupt);
  await page.evaluate(({key,original})=>localStorage.setItem(key,original),{key,original});
  await room("sds600-training");await visible('[aria-label="SDS600 study folder"]');
 });
 await step("Corrupt library catalog is preserved, exported and recovered without resetting subjects",async()=>{
  await click('[data-library="home"]');
  await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
  const original=await page.evaluate(()=>localStorage.getItem("folio.library.v2"));
  const corrupt='  {"folders": [';
  await page.evaluate(raw=>localStorage.setItem("folio.library.v2",raw),corrupt);
  await page.reload();await visible('[data-library="retry-catalog"]');
  assert.match(await page.locator("#saved").innerText(),/Restore failed/);
  assert.equal(await page.locator('[data-library="newfolder"]').count(),0);
  assert.equal(await download('[data-library="export-unreadable-catalog"]'),corrupt);
  await click('[data-library="retry-catalog"]');
  await visible('[data-library="retry-catalog"]');
  await page.evaluate(()=>{location.hash="kind=pack&id=sds600-training&tab=teach"});
  await page.waitForFunction(()=>document.body.dataset.surface==="catalog-recovery");
  assert.equal(await page.evaluate(()=>localStorage.getItem("folio.library.v2")),corrupt);
  await page.evaluate(()=>localStorage.setItem("folio.library.v2",'{"files":[],"folders":null,"packs":[]}'));
  await click('[data-library="retry-catalog"]');
  await visible('[data-library="retry-catalog"]');
  assert.equal(await page.evaluate(()=>localStorage.getItem("folio.library.v2")),'{"files":[],"folders":null,"packs":[]}');
  await page.evaluate(raw=>localStorage.setItem("folio.library.v2",raw),original);
  await click('[data-library="retry-catalog"]');
  await visible('[aria-label="SDS600 study folder"]');
  await click('[data-library="home"]');
  await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
  assert.equal(await page.evaluate(()=>localStorage.getItem("folio.library.v2")),original);
  assert.ok(await page.getByRole("button",{name:/Renamed acceptance subject/}).count());
 });
 await step("Failed lesson preparation retains the selection and retries safely",async()=>{
  await room("sds600-training");await roadmap();
  const before=await page.evaluate(()=>({current:state.current,view:state.view,mockIndex:state.mockIndex}));
  const target=before.current===0?1:0;
  await page.evaluate(()=>{
    const original=ensureLesson;
    let failed=false;
    ensureLesson=async(...args)=>{
      if (!failed) {failed=true;throw Error("Injected lesson preparation failure");}
      return original(...args);
    };
  });
  await click('[data-action="openlesson"][data-i="'+target+'"]');
  await page.getByRole("alert").filter({hasText:"Injected lesson preparation failure"}).waitFor();
  assert.deepEqual(await page.evaluate(()=>({current:state.current,view:state.view,mockIndex:state.mockIndex})),before);
  await click('[data-action="retry"]');
  await page.waitForFunction(i=>state.current===i && state.view==="lesson" && !busy,target);
  assert.equal(await page.getByRole("alert").filter({hasText:"Injected lesson preparation failure"}).count(),0);
 });
 await step("Document catalog write failure rolls back and retries the same upload",async()=>{
  await click('[data-library="tab"][data-id="documents"]');await visible("#sds-upload");
  const before=await page.evaluate(()=>catalog.files.map(f=>f.id));
  await page.evaluate(()=>{
    const originalSave=catalogSave, originalAdd=Materials.add;
    window.uploadIds=[];
    Materials.add=async record=>{window.uploadIds.push(record.id);return originalAdd(record);};
    let fail=true;
    catalogSave=()=>{if(fail){fail=false;throw Error("Injected catalog quota");}return originalSave();};
  });
  await page.locator("#sds-upload").setInputFiles({name:"recovery source.txt",mimeType:"text/plain",buffer:Buffer.from("Recover this source exactly.")});
  await page.getByRole("alert").filter({hasText:"Injected catalog quota"}).waitFor();
  const id=await page.evaluate(()=>window.uploadIds[0]);
  assert.ok(id);
  assert.deepEqual(await page.evaluate(()=>catalog.files.map(f=>f.id)),before);
  assert.equal(await page.evaluate(async id=>Boolean(await Materials.get(id)),id),false);
  await click('[data-action="retry"]');
  await page.waitForFunction(id=>!busy && catalog.files.some(f=>f.id===id),id);
  assert.deepEqual(await page.evaluate(()=>window.uploadIds),[id,id]);
  assert.deepEqual(await page.evaluate(()=>catalog.files.map(f=>f.id)),[...before,id]);
  await page.reload();await visible("#sds-upload");
  assert.equal(await page.evaluate(async id=>(await Materials.get(id)).units[0].text,id),"Recover this source exactly.");
  assert.deepEqual(await page.evaluate(()=>catalog.files.map(f=>f.id)),[...before,id]);
 });

 await step("Study pack catalog failure, retry, load recovery and assessment reload",async()=>{
  await click('[data-library="home"]');
  await page.waitForFunction(()=>location.hash==="" && document.body.dataset.surface==="library");
  const before=await page.evaluate(()=>catalog.packs.map(p=>p.id));
  await page.evaluate(()=>{
    const originalSave=catalogSave,originalAdd=Materials.add,originalGet=Materials.get;
    window.packImportIds=[];
    Materials.add=async record=>{if(record.id.startsWith("pack/"))window.packImportIds.push(record.id);return originalAdd(record);};
    let failCommit=true,failLoad=true;
    catalogSave=()=>{if(failCommit){failCommit=false;throw Error("Injected pack catalog quota");}return originalSave();};
    Materials.get=async id=>{if(id.startsWith("pack/")&&failLoad){failLoad=false;throw Error("Injected pack read failure");}return originalGet(id);};
  });
  function exampleImportedPack(){
 const q={id:"q1",type:"single",prompt:"Choose the correct value",options:["A","B","C","D"],correct:"A",marks:2,model:"A is correct."};
 return {schema:"folio-pack-v1",subject:"Import acceptance subject",format:"Training",training:true,
  lessons:[{id:"l1",title:"First imported lesson",topics:["Example"],refs:[],sections:[{title:"Example",text:"Choose A."}],questions:[q]}],
  mocks:[{id:"m1",title:"Mock paper",questions:[q]}]};
}
  await page.locator("#import-pack").setInputFiles({name:"example-pack.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(exampleImportedPack()))});
  await page.getByRole("alert").filter({hasText:"Injected pack catalog quota"}).waitFor();
  const key=await page.evaluate(()=>window.packImportIds[0]);
  assert.ok(key);
  assert.deepEqual(await page.evaluate(()=>catalog.packs.map(p=>p.id)),before);
  // Use native IDB through the unmodified read path after the injected read failure is consumed on load.
  await click('[data-action="retry"]');
  await page.getByRole("alert").filter({hasText:"Injected pack read failure"}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.packImportIds),[key,key]);
  assert.deepEqual(await page.evaluate(()=>catalog.packs.map(p=>p.id)),[...before,key.slice(5)]);
  await click('[data-library="retry-pack"]');
  await visible('[data-action="openlesson"]');
  await page.waitForFunction(()=>historyOwner?.workspace===state && historyLoad!==null);
  await click('[data-action="openlesson"][data-i="0"]');
  await click('[data-action="starttest"]');
  await visible('input[type=radio][data-key]');
  await page.locator('fieldset.choices').first().locator('input').first().check();
  await click('[data-action="submit"]');await visible("#attempt-picker");
  const at=JSON.parse(await download('[data-library="export-attempt"]'));
  assert.equal(at.result.earned,2);assert.equal(at.result.max,2);
  await page.reload();await visible("#attempt-picker");
  const restored=JSON.parse(await download('[data-library="export-attempt"]'));
  assert.equal(restored.id,at.id);assert.deepEqual(restored.answers,at.answers);
  assert.equal(restored.result.earned,2);
 });
 await step("Malformed AI content is rejected before publication",async()=>{
  const before=await page.evaluate(()=>JSON.stringify({plan:state.plan,lessons:state.lessons,tests:state.tests,results:state.results}));
  const results=await page.evaluate(async()=>{
    const original=window.requestFolioTutor;
    const inputs=[["chat",{answer:42}],["digest",{text:[]}],["roadmap",{subject:"Bad",lessons:[null]}],
      ["lesson",{sections:[{title:"Bad",text:"Example",explorer:{title:"Steps",steps:[null]}}]}],
      ["test",{questions:[{prompt:"Bad",type:"calculation",marks:2,correct:"wrong"}]}]];
    const codes=[];
    try{
      for(const [task,payload] of inputs){
        window.requestFolioTutor=async()=>({ok:true,content:JSON.stringify(payload)});
        try{await ask(task,{});codes.push("accepted");}catch(e){codes.push(e.code);}
      }
      window.requestFolioTutor=async()=>({ok:true,content:JSON.stringify({answer:"Valid response"})});
      codes.push((await ask("chat",{})).answer);
    }finally{window.requestFolioTutor=original;}
    return codes;
  });
  assert.deepEqual(results,[...Array(5).fill("AI_RESPONSE_INVALID"),"Valid response"]);
  assert.equal(await page.evaluate(()=>JSON.stringify({plan:state.plan,lessons:state.lessons,tests:state.tests,results:state.results})),before);
 });
 await step("Invalid feedback never changes a saved grade or frozen answer",async()=>{
  const before=JSON.parse(await download('[data-library="export-attempt"]'));
  const rows=before.result.rows.map(r=>({...r,earned:999}));
  await page.locator("#import-feedback").setInputFiles({name:"invalid-marks.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({schema:"folio-feedback-v1",attemptId:before.id,rows}))});
  await page.getByRole("alert").filter({hasText:"invalid mark allocation"}).waitFor();
  const after=JSON.parse(await download('[data-library="export-attempt"]'));
  assert.deepEqual(after.result,before.result);
  assert.deepEqual(after.answers,before.answers);
 });
 await step("Native IndexedDB abort and duplicate insert preserve committed records",async()=>{
  const result=await page.evaluate(async()=>{
    const id="qa/transaction/"+crypto.randomUUID();
    const before={id,content:"original"};
    const originalAdd=IDBObjectStore.prototype.add;
    let rejected=false,duplicate=false;
    try {
      IDBObjectStore.prototype.add=function(...args){
        const request=originalAdd.apply(this,args);
        request.addEventListener("success",()=>this.transaction.abort(),{once:true});
        return request;
      };
      try{await Materials.add(before);}catch(e){rejected=e.code==="IDB_TRANSACTION_FAILED";}
    }finally{IDBObjectStore.prototype.add=originalAdd;}
    const absent=(await Materials.get(id))===undefined;
    await Materials.add(before);
    try{await Materials.add({id,content:"changed"});}catch{duplicate=true;}
    const preserved=(await Materials.get(id)).content==="original";
    await Materials.remove(id);
    return {rejected,absent,duplicate,preserved};
  });
  assert.deepEqual(result,{rejected:true,absent:true,duplicate:true,preserved:true});
 });
 await step("Deferred built-in packs retain room identities and assessment allocations",async()=>{
  const result=await page.evaluate(async()=>{
    await ensureLegacyArchive();
    const names=Object.keys(SDS600Modes.packs);
    const packs=names.map(name=>SDS600Modes.packs[name]);
    const training=getSDS600Training();
    return {names,counts:packs.map(p=>p.lessons.length),trainingCount:training.lessons.length,
      mocks:training.mocks.map(m=>total(m)),stable:training===getSDS600Training(),
      distinct:packs.every(p=>p!==SDS600Expanded&&p!==training)};
  });
  assert.deepEqual(result,{names:["mcq","math","python"],counts:[14,14,14],trainingCount:14,mocks:[100,100],stable:true,distinct:true});
 });
 await step("All archived mode routes preserve lesson and mock assessment identities",async()=>{
  await page.setViewportSize({width:1440,height:1000});
  for(const mode of ["mcq","math","python"]){
   const id="sds600-mode-"+mode;
   await click('[data-library="home"]');
   await page.waitForFunction(()=>location.hash===""&&document.body.dataset.surface==="library");
   await room(id);await visible('[data-action="openlesson"]');
   await page.waitForFunction(id=>room?.id===id&&!busy&&historyStatus==="ready",id);
   await roadmap();
   const expected=await page.evaluate(id=>{
    const p=legacyPack(id);
    return {lesson:p.lessons[0].questions,mock:availableMocks(p)[0].questions};
   },id);
   const verify=async(key,questions)=>{
    await visible(".testhead");
    await page.waitForFunction(()=>!busy&&historyStatus==="ready");
    const test=await page.evaluate(()=>({scope:sessionKey,id:currentTest().id,questions:currentTest().questions,total:total(currentTest())}));
    assert.equal(test.scope,"folio.room.pack."+id);
    assert.equal(test.id,"pack-"+id+"/"+key);
    assert.deepEqual(test.questions,questions);
    assert.ok(test.total>0);
    await page.screenshot({path:resolve(report,"archive-"+mode+"-"+key+".png"),fullPage:true});
    await page.reload();await visible(".testhead");
    await page.waitForFunction(()=>!busy&&historyStatus==="ready");
    assert.deepEqual(await page.evaluate(()=>({scope:sessionKey,id:currentTest().id,questions:currentTest().questions,total:total(currentTest())})),test);
   };
   await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');
   await click('[data-action="starttest"]');
   await verify("lesson-0",expected.lesson);
   await click('[data-library="tab"][data-id="teach"]');await roadmap();
   await click('[data-library="mock-paper"][data-index="0"]');
   await verify("mock",expected.mock);
  }
 });
 await step("No network requests or uncaught errors",async()=>{assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});
} catch(e){await page.screenshot({path:resolve(report,"failure.png"),fullPage:true}).catch(()=>{});throw e;}
finally{await writeFile(resolve(report,"results.json"),JSON.stringify({results,errors,requests,startup},null,2));await browser.close();}
