import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { subjects } from "./folio-universal-fixtures.mjs";

const report=resolve("folio-browser-report");
await mkdir(report,{recursive:true});
const url=pathToFileURL(resolve("folio-release/Folio_SDS600_Offline.html")).href;
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1280,height:900}});
const requests=[],errors=[],results=[],completed=[];
await context.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort();});
const page=await context.newPage();
page.on("pageerror",e=>errors.push(e.message));
page.on("dialog",d=>d.accept());
const click=sel=>page.locator(sel).first().click();
const visible=sel=>page.locator(sel).first().waitFor({state:"visible"});
const idle=()=>page.waitForFunction(()=>!busy);
const tab=async name=>{
 await click('.room-tabs [data-id="'+name+'"]');
 await page.waitForFunction(name=>document.body.dataset.surface===name,name);
};
const home=async()=>{
 await click('[data-library="home"]');
 await page.waitForFunction(()=>document.body.dataset.surface==="library"&&location.hash==="");
};
const download=async sel=>{
 const [d]=await Promise.all([page.waitForEvent("download"),click(sel)]);
 return JSON.parse(await readFile(await d.path(),"utf8"));
};
async function installMock(fixture){
 await page.evaluate(f=>{
  window.fixtureCalls=[];
  window.failFirstMark=Boolean(f.code);
  window.failFirstMock=f.marker==="BIO_FIXTURE_CELL";
  window.requestFolioTutor=async ({data})=>{
   const ctx=JSON.parse(data.context);
   window.fixtureCalls.push({task:data.task,context:ctx});
   // Verify the application actually supplied the uploaded source; never
   // return fixture content when another subject's data was sent.
   if(typeof ctx.sources!=="string"||!ctx.sources.includes(f.marker))
     return {ok:false,code:"AI_RESPONSE_INVALID",error:"Fixture source missing"};
   let payload;
   if(data.task==="chat")payload={answer:"From "+f.file+": "+f.text};
   else if(data.task==="roadmap")payload={subject:f.name,format:"Fixture training",lessons:[{title:f.topic,chapter:"Foundations",difficulty:"Easy",topics:[f.topic],refs:[f.file]}]};
   else if(data.task==="lesson")payload={sections:[{title:"Concept",text:f.text},{title:"Worked example",text:f.questions[0].model,table:[["Source","Topic"],[f.file,f.topic]],explorer:{title:"Review",steps:[{label:"Read",detail:f.text},{label:"Apply",detail:f.questions[0].model}]}},...(f.code?[{title:"Code example",text:"Push then pop.",code:f.questions[1].model}]:[])]};
   else if(data.task==="test")payload={title:f.topic+" assessment",questions:f.questions};
   else if(data.task==="mock"){
    if(window.failFirstMock){window.failFirstMock=false;return {ok:false,code:"AI_SERVICE_UNAVAILABLE",error:"Injected mock generation failure"};}
    payload={title:f.topic+" mock examination",questions:f.marker==="BIO_FIXTURE_CELL"?[{...f.questions[0],prompt:"Which structure contains genetic material?",correct:"Nucleus",model:"The nucleus contains genetic material."}]:f.questions};
   }
   else if(data.task==="mark"){
    if(window.failFirstMark){window.failFirstMark=false;return {ok:false,code:"AI_SERVICE_UNAVAILABLE",error:"Injected marking failure"};}
    if(ctx.questions.length!==1||ctx.questions[0].type!=="programming"||ctx.answers[ctx.questions[0].key]!==f.code)
      return {ok:false,code:"AI_RESPONSE_INVALID",error:"Wrong pending answer"};
    payload={rows:[{key:ctx.questions[0].key,earned:2,feedback:"Push is present; remove the item as well.",model:f.questions[1].model}],strengths:["Correct stack rule"],weaknesses:["Missing pop"],priorities:["Practise pop"],worked:"stack.pop()"};
   }else return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected fixture task"};
   return {ok:true,content:JSON.stringify(payload)};
  };
 },fixture);
}
try{
 await page.goto(url);
 await visible('[data-library="newfolder"]');
 assert.equal(await page.locator(".subject-card").count(),0);
 assert.equal(await page.evaluate(()=>catalog.folders.length),0);
 // Exercise real empty and long-title surfaces before the subject workflows.
 await page.setViewportSize({width:320,height:800});
 const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2);
 await page.getByText("Create your first subject folder or import a study pack to begin learning.",{exact:true}).waitFor();
 assert.ok(await noOverflow(),"Empty library overflows at 320px");
 await page.screenshot({path:resolve(report,"ux-empty-library-320.png"),fullPage:true});
 const longTitle="Subject_"+"UnbrokenTitle".repeat(12);
 const longFile="Document_"+"UnbrokenName".repeat(12)+".txt";
 await click('[data-library="newfolder"]');
 await visible("#folder-name");
 await page.locator("#folder-name").fill(longTitle);
 await click("#folder-form button");
 await tab("documents");
 await page.getByText("Add documents to this folder from your library.",{exact:true}).waitFor();
 assert.ok(await noOverflow(),"Empty folder overflows at 320px");
 await page.screenshot({path:resolve(report,"ux-empty-folder-320.png"),fullPage:true});
 await tab("mock-exams");
 await page.getByText("Start with a roadmap",{exact:true}).waitFor();
 assert.ok(await noOverflow(),"Empty mock surface overflows at 320px");
 await tab("documents");
 await page.locator("#folder-upload").setInputFiles({name:longFile,mimeType:"text/plain",buffer:Buffer.from("Long title source")});
 await page.waitForFunction(file=>state.files.some(x=>x.name===file)&&!busy,longFile);
 await page.getByText(longFile,{exact:true}).first().waitFor();
 assert.ok(await noOverflow(),"Long document title overflows at 320px");
 await page.screenshot({path:resolve(report,"ux-long-document-320.png"),fullPage:true});
 await home();
 assert.ok(await noOverflow(),"Long subject title overflows at 320px: "+JSON.stringify(await page.evaluate(()=>Array.from(document.querySelectorAll("body *")).filter(e=>e.getBoundingClientRect().right>innerWidth+2).slice(0,15).map(e=>({tag:e.tagName,id:e.id,cls:e.className,width:e.getBoundingClientRect().width,right:e.getBoundingClientRect().right})))));
 await page.setViewportSize({width:1280,height:900});
 results.push({name:"Empty surfaces and long titles at 320px",status:"passed"});
 for(const f of subjects){
  try{
   await installMock(f);
   await click('[data-library="newfolder"]');
   await visible("#folder-name");
   await page.locator("#folder-name").fill(f.name);
   await click("#folder-form button");
   await page.getByRole("heading",{name:f.name,exact:true}).first().waitFor();
   const id=new URLSearchParams(new URL(page.url()).hash.slice(1)).get("id");
   assert.ok(id);
   await tab("documents");
   await page.locator("#folder-upload").setInputFiles({name:f.file,mimeType:"text/plain",buffer:Buffer.from(f.marker+"\n"+f.text)});
   await page.waitForFunction(file=>state.files.some(x=>x.name===file)&&!busy,f.file);
   await visible(".reader-name");
   assert.match(await page.locator(".reader-name").innerText(),new RegExp(f.file));
   // Impatient learner: rapid route changes must end in the requested room.
   await page.evaluate(()=>{const original=location.hash;const params=new URLSearchParams(original.slice(1));for(const name of ["chat","documents","overview","documents"]){params.set("tab",name);location.hash=params.toString();}location.hash=original;});
   await page.waitForFunction(()=>document.body.dataset.surface==="documents");
   await visible(".reader-name");
   assert.match(await page.locator(".reader-name").innerText(),new RegExp(f.file));
   await tab("chat");
   await page.locator("#chat-input").fill("Explain the uploaded source.");
   await click("#chat-form button");
   await page.getByText("From "+f.file+": "+f.text,{exact:true}).waitFor();
   await idle();
   await tab("roadmap");
   await click('[data-action="plan"]');
   await visible('[data-action="openlesson"]');
   await idle();
   assert.equal(await page.evaluate(()=>state.plan.subject),f.name);
   await click('[data-action="openlesson"][data-i="0"]');
   await visible('[data-action="starttest"]');
   await idle();
   assert.ok((await page.locator(".prose").innerText()).includes(f.text));
   await click('[data-action="starttest"]');
   await visible(".testhead");
   await idle();
   assert.match(await page.locator(".testhead").innerText(),new RegExp(f.max+" marks"));
   for(const answer of f.multi||[f.answer]){
    await page.locator(".option").filter({hasText:answer}).first().locator("input").check();
   }
   if(f.code||f.calculation)await page.locator("textarea[data-key]").fill(f.code||f.calculation);
   const backup=await download('[data-library="download-draft"]');
   assert.equal(Object.keys(backup.answers).length,f.questions.length);
   if(f.code||f.calculation){
    // Breaker: a long answer must survive backup and restoration without truncation.
    const longAnswer="x".repeat(5000);
    await page.locator("textarea[data-key]").fill(longAnswer);
    const longBackup=await download('[data-library="download-draft"]');
    assert.ok(Object.values(longBackup.answers).includes(longAnswer));
    await page.locator("textarea[data-key]").fill("temporary edit");
    await page.locator("#restore-draft").setInputFiles({name:"renamed-backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(longBackup))});
    await page.waitForFunction(value=>document.querySelector("textarea[data-key]")?.value===value,longAnswer);
    await page.locator("#restore-draft").setInputFiles({name:"backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
    await page.waitForFunction(value=>document.querySelector("textarea[data-key]")?.value===value,f.code||f.calculation);
   }
   await click('[data-action="submit"]');
   await visible("#attempt-picker");
   await idle();
   let attempt=await download('[data-library="export-attempt"]');
   assert.deepEqual(attempt.answers,backup.answers);
   let callsBeforeMarkingReload=[];
   if(f.code){
    assert.equal(attempt.result.earned,2);
    assert.equal(attempt.result.markedMax,2);
    assert.equal(attempt.result.max,5);
    const frozenId=attempt.id;
    // Audit Pack v2 §9d: fail marking, reload BEFORE retry, then recover
    // the exact committed submission and partial grade from real IndexedDB.
    const partial=attempt;
    assert.match(partial.result.priorities.join(" "),/AI marking could not finish/);
    const pendingRows=partial.result.rows.filter(row=>row.earned===null);
    assert.equal(pendingRows.length,1);
    const protectedRows=partial.result.rows.filter(row=>row.earned!==null);
    const durable=await page.evaluate(async ({id,scope})=>({
      snapshot:await Materials.get(id),grade:await Materials.get("grade/"+id),
      keys:await Materials.attemptKeys(scope)
    }),{id:frozenId,scope:partial.scope});
    assert.deepEqual(durable.keys,[frozenId]);
    assert.deepEqual(durable.snapshot.answers,backup.answers);
    assert.deepEqual(durable.snapshot.test,partial.test);
    assert.deepEqual(durable.grade.result,partial.result);
    callsBeforeMarkingReload=await page.evaluate(()=>window.fixtureCalls);
    assert.equal(callsBeforeMarkingReload.filter(c=>c.task==="mark").length,1);
    await page.screenshot({path:resolve(report,"marking-failure-before-reload.png"),fullPage:true});
    await page.reload();
    await visible("#attempt-picker");
    await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
    assert.equal(await page.locator("#attempt-picker").inputValue(),frozenId);
    assert.equal(await page.locator("#attempt-picker option").count(),1);
    assert.deepEqual(await download('[data-library="export-attempt"]'),partial);
    assert.deepEqual(await page.evaluate(async ({id,scope})=>({
      snapshot:await Materials.get(id),grade:await Materials.get("grade/"+id),
      keys:await Materials.attemptKeys(scope)
    }),{id:frozenId,scope:partial.scope}),durable);
    await visible('[data-library="retry-mark"]');
    assert.match(await page.locator("#main").innerText(),/3 marks await review/);
    await page.screenshot({path:resolve(report,"marking-failure-after-reload.png"),fullPage:true});
    // Reinstall only the deterministic test bridge, not any learner state.
    // Its fresh log makes the explicit post-reload request independently checkable.
    await installMock(f);
    await page.evaluate(()=>{window.failFirstMark=false;});
    await click('[data-library="retry-mark"]');
    await idle();
    await visible("#attempt-picker");
    attempt=await download('[data-library="export-attempt"]');
    assert.equal(attempt.id,frozenId);
    assert.deepEqual(attempt.answers,backup.answers);
    assert.deepEqual(attempt.test,partial.test);
    for(const row of protectedRows)assert.deepEqual(attempt.result.rows.find(r=>r.key===row.key),row);
    const retryCalls=await page.evaluate(()=>window.fixtureCalls.filter(c=>c.task==="mark"));
    assert.equal(retryCalls.length,1);
    assert.deepEqual(retryCalls[0].context.questions.map(q=>q.key),pendingRows.map(row=>row.key));
    assert.deepEqual(retryCalls[0].context.answers,Object.fromEntries(pendingRows.map(row=>[row.key,partial.answers[row.key]])));
    assert.equal(attempt.result.markedMax,f.max);
    assert.equal(attempt.result.earned,f.expected);
    assert.deepEqual(await page.evaluate(scope=>Materials.attemptKeys(scope),partial.scope),[frozenId]);
    assert.deepEqual(await page.evaluate(id=>Materials.get(id),frozenId),durable.snapshot);
    assert.deepEqual(await page.evaluate(id=>Materials.get("grade/"+id),frozenId),{id:"grade/"+frozenId,result:attempt.result});
    await page.screenshot({path:resolve(report,"marking-recovered-after-retry.png"),fullPage:true});
    results.push({name:"Failed marking survives reload before retry",status:"passed",before:{earned:partial.result.earned,markedMax:partial.result.markedMax,max:partial.result.max},after:{earned:attempt.result.earned,markedMax:attempt.result.markedMax,max:attempt.result.max},sameSubmission:true,protectedRowsUnchanged:true});
    console.log("PASS failed marking survives reload before retry: same frozen snapshot and local marks; only pending rows marked");
   }
   assert.equal(attempt.result.earned,f.expected);
   assert.equal(attempt.result.max,f.max);
   assert.equal(attempt.result.markedMax,f.max);
   // Skeptical learner: exported score must match its immutable answer snapshot.
   assert.deepEqual(attempt.answers,backup.answers);
   const calls=[...callsBeforeMarkingReload,...await page.evaluate(()=>window.fixtureCalls)];
   for(const task of ["chat","roadmap","lesson","test"])assert.ok(calls.some(c=>c.task===task),task+" was not requested");
   assert.equal(calls.filter(c=>c.task==="mark").length,f.code?2:0);
   for(const call of calls){
    assert.ok(call.context.sources.includes(f.marker));
    for(const other of subjects.filter(x=>x!==f))assert.ok(!call.context.sources.includes(other.marker),"Cross-subject source contamination");
   }
   let mockAttempt=null;
   if(f.marker==="BIO_FIXTURE_CELL"){
    // The final lesson links to Mock Exams, not back to the lesson roadmap.
    await click('[data-library="next-lesson"]');
    await page.waitForFunction(()=>document.body.dataset.surface==="mock-exams");
    await visible('[data-library="mock-paper"][data-index="0"]');
    assert.equal(await page.locator('[data-assessment-status="mock"]').innerText(),"Not started");
    await click('[data-library="mock-paper"][data-index="0"]');
    await page.getByRole("alert").filter({hasText:"The tutor service is unavailable. Please retry."}).waitFor();
    assert.equal(await page.evaluate(()=>state.current),0);
    assert.equal(await page.evaluate(()=>Boolean(state.tests.mock)),false);
    await click('[data-action="retry"]');
    await visible(".testhead");
    await idle();
    assert.equal(await page.evaluate(()=>activeKey()),"mock");
    assert.match(await page.locator("#main").innerText(),/Which structure contains genetic material/);
    await page.locator(".option").filter({hasText:"Nucleus"}).locator("input").check();
    const mockBackup=await download('[data-library="download-draft"]');
    assert.notEqual(mockBackup.assessment.id,backup.assessment.id);
    assert.equal(mockBackup.answers.q1,"Nucleus");
    assert.equal(await page.evaluate(id=>state.answers[id].q1,backup.assessment.id),f.answer);
    await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
    mockAttempt=await download('[data-library="export-attempt"]');
    assert.equal(mockAttempt.k,"mock");
    assert.equal(mockAttempt.result.earned,2);
    assert.equal(mockAttempt.result.max,2);
    assert.deepEqual(await page.evaluate(()=>cumulativeReviewed()),[4,4,4]);
    const mockCalls=await page.evaluate(()=>window.fixtureCalls.filter(c=>c.task==="mock"));
    assert.equal(mockCalls.length,2);
    for(const call of mockCalls){
      assert.equal(call.context.lesson,"Full course");
      assert.ok(call.context.sources.includes(f.marker));
      for(const other of subjects.filter(x=>x!==f))assert.ok(!call.context.sources.includes(other.marker));
    }
    await tab("mock-exams");
    assert.equal(await page.locator('[data-assessment-status="mock"]').innerText(),"Fully marked");
    assert.match(await page.locator("#main").innerText(),/2 marks/);
    await click('[data-library="mock-paper"][data-index="0"]');await visible("#attempt-picker");
    assert.deepEqual(await download('[data-library="export-attempt"]'),mockAttempt);
    await page.locator("#attempt-picker").selectOption(attempt.id);
    assert.deepEqual(await download('[data-library="export-attempt"]'),attempt);
    console.log("PASS universal mock generation, retry, independent draft, scoring and review");
   }
   await page.setViewportSize({width:360,height:800});
   assert.ok(await noOverflow(),"Mobile results overflow: "+JSON.stringify(await page.evaluate(()=>Array.from(document.querySelectorAll("body *")).filter(e=>e.getBoundingClientRect().right>innerWidth+2).slice(0,15).map(e=>({tag:e.tagName,id:e.id,cls:e.className,width:e.getBoundingClientRect().width,right:e.getBoundingClientRect().right})))));
   await page.screenshot({path:resolve(report,"persona-mobile-"+f.marker+".png"),fullPage:true});
   await page.setViewportSize({width:1280,height:900});
   await tab("revision");
   await page.getByRole("heading",{name:"Revision priorities",exact:true}).waitFor();
   if(f.code)assert.ok((await page.locator("#main").innerText()).includes("Practise pop"));
   await tab("results");
   await page.reload();await visible("#attempt-picker");await idle();
   await page.waitForFunction(()=>historyStatus==="ready");
   const restored=await download('[data-library="export-attempt"]');
   assert.deepEqual(restored,attempt);
   if(mockAttempt){
    await page.locator("#attempt-picker").selectOption(mockAttempt.id);
    assert.deepEqual(await download('[data-library="export-attempt"]'),mockAttempt);
    await page.locator("#attempt-picker").selectOption(attempt.id);
   }
   completed.push({id,name:f.name,attempt,mockAttempt});
   await page.screenshot({path:resolve(report,"universal-"+completed.length+".png"),fullPage:true});
   results.push({name:f.name,status:"passed",score:attempt.result.earned,max:f.max});
   console.log("PASS universal workflow: "+f.name);
   await home();
  }catch(e){results.push({name:f.name,status:"failed",error:String(e)});throw e;}
 }
 for(const record of completed){
  await click('.subject-card[data-id="'+record.id+'"]');
  await page.getByRole("heading",{name:record.name,exact:true}).first().waitFor();
  await tab("results");
  await visible("#attempt-picker");
  await page.waitForFunction(()=>historyStatus==="ready");
  assert.equal(await page.locator("#attempt-picker option").count(),record.mockAttempt?2:1);
  await page.locator("#attempt-picker").selectOption(record.attempt.id);
  assert.deepEqual(await download('[data-library="export-attempt"]'),record.attempt);
  if(record.mockAttempt){
   await page.locator("#attempt-picker").selectOption(record.mockAttempt.id);
   assert.deepEqual(await download('[data-library="export-attempt"]'),record.mockAttempt);
  }
  await home();
 }
 // Two tabs in the same browser profile must recover the same frozen history.
 const second=await context.newPage();
 second.on("pageerror",e=>errors.push(e.message));
 try{
  await second.goto(url);
  await second.locator('[data-library="newfolder"]').waitFor();
  const record=completed[0];
  await second.locator('.subject-card[data-id="'+record.id+'"]').click();
  await second.locator('.room-tabs [data-id="results"]').click();
  await second.locator("#attempt-picker").waitFor();
  await second.waitForFunction(()=>historyStatus==="ready");
  await second.locator("#attempt-picker").selectOption(record.attempt.id);
  const [file]=await Promise.all([second.waitForEvent("download"),second.locator('[data-library="export-attempt"]').click()]);
  assert.deepEqual(JSON.parse(await readFile(await file.path(),"utf8")),record.attempt);
  await second.reload();
  await second.locator("#attempt-picker").waitFor();
  await second.waitForFunction(()=>historyStatus==="ready");
  assert.equal(await second.locator("#attempt-picker").inputValue(),record.attempt.id);
  await second.screenshot({path:resolve(report,"persona-second-tab.png"),fullPage:true});
  results.push({name:"Shared-profile second-tab frozen history recovery",status:"passed"});
 }finally{await second.close();}
 // Audit Pack v2 §9a: use an isolated synthetic offline pack, not a
 // production course or a mutation of the existing subject fixtures.
 {
  const lessonTitle="Lesson_"+ "X".repeat(193);
  assert.equal(lessonTitle.length,200);
  const blankQuestions=Array.from({length:40},(_,i)=>i%3===0?
    {id:"q"+i,type:"programming",prompt:"Write a short example "+(i+1),marks:2}:
    i%3===1?{id:"q"+i,type:"single",prompt:"Select an option "+(i+1),marks:2,options:["A","B","C","D"],correct:"A",model:"A is correct."}:
    {id:"q"+i,type:"multi",prompt:"Select two options "+(i+1),marks:2,options:["A","B","C","D"],correct:["A","B"],model:"A and B are correct."});
  const fixture={schema:"folio-pack-v1",subject:"Blank assessment UX fixture",format:"Training",training:true,
    lessons:[{id:"blank-lesson",title:lessonTitle,difficulty:"Easy",topics:["Practice"],refs:[],sections:[{title:"Practice",text:"Read the question before answering."}],questions:blankQuestions}],
    mocks:[{id:"blank-mock",title:"Blank mock examination",questions:blankQuestions}]};
  await page.setViewportSize({width:320,height:800});
  await page.locator("#import-pack").setInputFiles({name:"blank-assessment-fixture.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(fixture))});
  await visible('[data-action="openlesson"]');await idle();
  assert.ok(await noOverflow(),"Long lesson title overflows roadmap");
  await page.screenshot({path:resolve(report,"ux-long-lesson-roadmap-320.png"),fullPage:true});
  await click('[data-action="openlesson"][data-i="0"]');
  await visible('[data-action="starttest"]');await idle();
  assert.equal(await page.locator("#main .hero h1").innerText(),lessonTitle);
  assert.ok(await noOverflow(),"Long lesson title overflows teaching screen");
  await page.screenshot({path:resolve(report,"ux-long-lesson-320.png"),fullPage:true});
  await click('[data-action="starttest"]');await visible(".testhead");await idle();
  async function blankSubmission(label,k){
    assert.match(await page.locator("#tally").innerText(),/0\s*\/\s*40 answered/);
    assert.equal(await page.locator("#meter").getAttribute("aria-valuenow"),"0");
    assert.equal(await page.locator("#meter").getAttribute("aria-valuemax"),"40");
    assert.equal(await page.locator(".question").count(),40);
    const backup=await download('[data-library="download-draft"]');
    assert.equal(Object.keys(backup.answers).length,40);
    assert.ok(Object.values(backup.answers).every(v=>v===""||(Array.isArray(v)&&v.length===0)));
    await click(".question-navigation summary");
    assert.equal(await page.locator("#questionlinks button").count(),40);
    assert.match(await page.locator("#questionlinks button").last().innerText(),/Question 40 · unanswered/);
    assert.ok(await noOverflow(),"Blank assessment overflows at 320px");
    await page.screenshot({path:resolve(report,"ux-"+label+"-unanswered-320.png"),fullPage:true});
    await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
    const attempt=await download('[data-library="export-attempt"]');
    assert.equal(attempt.k,k);
    assert.deepEqual(attempt.answers,backup.answers);
    assert.equal(attempt.result.earned,0);
    assert.equal(attempt.result.max,80);
    assert.equal(attempt.result.markedMax,80);
    assert.equal(attempt.result.rows.length,40);
    assert.ok(attempt.result.rows.every(row=>row.earned===0&&row.feedback==="Unanswered."));
    assert.equal(await page.locator('[data-library="retry-mark"]').count(),0);
    assert.ok(await noOverflow(),"Blank results overflow at 320px");
    await page.screenshot({path:resolve(report,"ux-"+label+"-results-320.png"),fullPage:true});
    return attempt;
  }
  const lesson=await blankSubmission("blank-lesson","lesson-0");
  await click('[data-library="next-lesson"]');
  await visible('[data-library="mock-paper"][data-index="0"]');
  await click('[data-library="mock-paper"][data-index="0"]');await visible(".testhead");await idle();
  const mock=await blankSubmission("blank-mock","mock");
  assert.notEqual(mock.id,lesson.id);
  assert.notEqual(mock.test.id,lesson.test.id);
  assert.deepEqual(await page.evaluate(()=>cumulativeReviewed()),[0,160,160]);
  await page.reload();await visible("#attempt-picker");await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
  await page.locator("#attempt-picker").selectOption(lesson.id);
  assert.deepEqual(await download('[data-library="export-attempt"]'),lesson);
  await page.locator("#attempt-picker").selectOption(mock.id);
  assert.deepEqual(await download('[data-library="export-attempt"]'),mock);
  await page.evaluate(()=>{
    toast("First recovery error");toast("Second recovery error");toast("Third_"+ "E".repeat(160));
  });
  const notice=await page.locator("#toast").innerText();
  for(const part of ["First recovery error","Second recovery error","Third_"])assert.ok(notice.includes(part));
  assert.ok(await noOverflow(),"Simultaneous notices overflow at 320px");
  await page.screenshot({path:resolve(report,"ux-three-errors-320.png"),fullPage:true});
  await home();
  await page.setViewportSize({width:1280,height:900});
  results.push({name:"40 unanswered questions, blank mock, 200-character lesson and simultaneous notices",status:"passed"});
  console.log("PASS final UX blank assessment and long-title acceptance");
 }
 // Phase 2 acceptance: two substantially different subjects with multi-document
 // uploads, status/retry on unreadable material, editable roles, memo linking,
 // heading source references, bounded priority-aware retrieval and teaching.
 {
  const phase2Subjects=[
   {
    name:"Cloud Architecture Phase 2",
    marker:"CLOUD_P2_MARKER",
    guideName:"cloud-guide.md",
    guideBody:"# Shared Responsibility\nCLOUD_P2_MARKER AWS manages security of the cloud while customers manage security in the cloud.\n\n## IAM Policies\nApply least privilege using JSON policy documents.\n\n"+Array.from({length:12},(_,i)=>"## Appendix "+(i+1)+"\nCLOUD_UNRELATED_FILLER_"+i+" ".repeat(2600)+"end").join("\n\n"),
    pointersName:"cloud-exam-pointers.txt",
    pointersBody:"CLOUD_P2_POINTERS Only Shared Responsibility and IAM Policies are examinable.",
    paperName:"cloud-past-paper-2025.txt",
    paperBody:"Q1: Explain the Shared Responsibility Model (4 marks).",
    memoName:"cloud-marking-memo-2025.txt",
    memoBody:"Memo Q1: Award 2 marks for cloud provider scope and 2 marks for customer scope.",
    query:"Explain Shared Responsibility and IAM least privilege",
    expectedHeading:"cloud-guide.md · Shared Responsibility",
    omittedFiller:"CLOUD_UNRELATED_FILLER_11"
   },
   {
    name:"Systems Programming Phase 2",
    marker:"SYS_P2_MARKER",
    guideName:"systems-guide.md",
    guideBody:"# Memory Safety\nSYS_P2_MARKER Stack frames unwind automatically while heap allocations must be freed once.\n\n## Pointer Aliasing\nAvoid dangling pointers after deallocation.\n\n"+Array.from({length:12},(_,i)=>"## Historical Note "+(i+1)+"\nSYS_UNRELATED_FILLER_"+i+" ".repeat(2600)+"end").join("\n\n"),
    pointersName:"systems-exam-pointers.txt",
    pointersBody:"SYS_P2_POINTERS Focus on Memory Safety and heap deallocation.",
    paperName:"systems-past-paper-2025.txt",
    paperBody:"Q1: Distinguish stack and heap memory lifetimes (4 marks).",
    memoName:"systems-marking-memo-2025.txt",
    memoBody:"Memo Q1: Award 2 marks for stack lifetime and 2 marks for explicit heap deallocation.",
    query:"Explain Memory Safety and heap allocations",
    expectedHeading:"systems-guide.md · Memory Safety",
    omittedFiller:"SYS_UNRELATED_FILLER_11"
   }
  ];
  for(const s of phase2Subjects){
   await page.evaluate(subj=>{
    window.p2Calls=[];
    window.requestFolioTutor=async ({data})=>{
     const ctx=JSON.parse(data.context);
     window.p2Calls.push({task:data.task,context:ctx});
     if(data.task==="digest")return {ok:true,content:JSON.stringify({text:subj.marker+" digest summary"})};
     if(data.task==="chat")return {ok:true,content:JSON.stringify({answer:"Cited "+subj.expectedHeading+" ("+subj.marker+")"})};
     if(data.task==="roadmap")return {ok:true,content:JSON.stringify({subject:subj.name,format:"Phase 2 syllabus",lessons:[{title:"Core Topic",chapter:"Unit 1",difficulty:"Easy",topics:[subj.query],refs:[subj.expectedHeading]}]})};
     if(data.task==="lesson")return {ok:true,content:JSON.stringify({sections:[{title:"Grounded Lesson",text:"Using "+subj.expectedHeading+": "+subj.marker}]})};
     return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected task"};
    };
   },s);
   await click('[data-library="newfolder"]');
   await visible("#folder-name");
   await page.locator("#folder-name").fill(s.name);
   await click("#folder-form button");
   await page.getByRole("heading",{name:s.name,exact:true}).first().waitFor();
   await tab("documents");
   await page.locator("#folder-upload").setInputFiles([
    {name:s.guideName,mimeType:"text/markdown",buffer:Buffer.from(s.guideBody)},
    {name:s.pointersName,mimeType:"text/plain",buffer:Buffer.from(s.pointersBody)},
    {name:s.paperName,mimeType:"text/plain",buffer:Buffer.from(s.paperBody)},
    {name:s.memoName,mimeType:"text/plain",buffer:Buffer.from(s.memoBody)},
    {name:"corrupt-unreadable.docx",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",buffer:Buffer.from("not-a-valid-zip")}
   ]);
   await page.waitForFunction(()=>state.files.length===5&&!busy);
   await page.waitForFunction(()=>Array.from(document.querySelectorAll("[data-doc-status]")).every(el=>["Ready","Failed"].includes(el.textContent)));
   // Unreadable file must show Failed, retain retry button, and never fabricate units on retry.
   const failedId=await page.evaluate(()=>state.files.find(f=>f.name==="corrupt-unreadable.docx").id);
   assert.equal(await page.locator('[data-doc-status="'+failedId+'"]').innerText(),"Failed");
   await click('[data-extract-id="'+failedId+'"]');
   await idle();
   assert.equal(await page.locator('[data-doc-status="'+failedId+'"]').innerText(),"Failed");
   assert.deepEqual(await page.evaluate(async id=>(await Materials.get(id)).units,failedId),[]);
   // Edit a document role and link the marking memorandum directly inside Documents.
   const paperId=await page.evaluate(name=>state.files.find(f=>f.name===name).id,s.paperName);
   const memoId=await page.evaluate(name=>state.files.find(f=>f.name===name).id,s.memoName);
   const guideId=await page.evaluate(name=>state.files.find(f=>f.name===name).id,s.guideName);
   await page.locator('[data-file="'+guideId+'"]').selectOption("Textbook");
   assert.equal(await page.evaluate(id=>catalog.files.find(f=>f.id===id).role,guideId),"Textbook");
   await page.locator('[data-file="'+guideId+'"]').selectOption("Study guide");
   await page.locator('[data-memo="'+memoId+'"]').selectOption(paperId);
   assert.equal(await page.evaluate(id=>catalog.files.find(f=>f.id===id).memoFor,memoId),paperId);
   await page.setViewportSize({width:360,height:800});
   assert.ok(await noOverflow(),"Phase 2 Documents tab overflows at 360px");
   await page.setViewportSize({width:1280,height:900});
   // Chat must use bounded, priority-ordered retrieval with actual heading references (not full document dump).
   await tab("chat");
   await page.locator("#chat-input").fill(s.query);
   await click("#chat-form button");
   await page.getByText("Cited "+s.expectedHeading+" ("+s.marker+")",{exact:true}).waitFor();
   await idle();
   // Build roadmap and teach a lesson from the uploaded documents.
   await tab("roadmap");
   await click('[data-action="plan"]');
   await visible('[data-action="openlesson"]');
   await idle();
   await click('[data-action="openlesson"][data-i="0"]');
   await visible('[data-action="starttest"]');
   await idle();
   assert.ok((await page.locator(".prose").innerText()).includes(s.expectedHeading));
   const p2Calls=await page.evaluate(()=>window.p2Calls);
   const chatCall=p2Calls.find(c=>c.task==="chat");
   const lessonCall=p2Calls.find(c=>c.task==="lesson");
   for(const call of [chatCall,lessonCall]){
    assert.ok(call,"Missing expected Phase 2 AI call");
    const src=call.context.sources;
    assert.ok(src.includes("Exam pointers · ["+s.pointersName+" · Section 1]"),"Missing prioritized exam pointers");
    assert.ok(src.includes("Study guide · ["+s.expectedHeading+"]"),"Missing Markdown heading source reference");
    assert.ok(src.indexOf("Exam pointers")<src.indexOf("Study guide"),"Exam pointers must precede Study guide");
    assert.ok(!src.includes(s.omittedFiller),"Unrelated large appendix must not be sent in full");
    assert.ok(!src.includes("corrupt-unreadable.docx"),"Unreadable failed file must not fabricate content");
    for(const other of phase2Subjects.filter(x=>x!==s))assert.ok(!src.includes(other.marker),"Cross-subject leak");
   }
   await home();
  }
  results.push({name:"Phase 2 multi-document status, roles, memo links and bounded priority retrieval across two subjects",status:"passed"});
  console.log("PASS Phase 2 universal document understanding across two subjects");
 }
 {
  // Phase 3: unfamiliar study guide -> 6 course inputs -> review/adjust saved roadmap -> reload without regeneration -> 6 lesson states + skip + continuation.
  await page.evaluate(()=>{
   window.p3Calls=[];
   window.p3FailMark=true;
   window.requestFolioTutor=async ({data})=>{
    const ctx=JSON.parse(data.context);
    window.p3Calls.push({task:data.task,context:ctx});
    if(data.task==="roadmap")return {ok:true,content:JSON.stringify({
     subject:"Microeconomics Fixture",format:"Exam-focused course",
     lessons:[
      {title:"Demand and Supply",chapter:"Part 1",difficulty:"Easy",topics:["Demand curve","Equilibrium"],refs:["micro-guide.md · Unit 1"]},
      {title:"Consumer Surplus",chapter:"Part 1",difficulty:"Intermediate",topics:["Willingness to pay"],refs:["micro-guide.md · Unit 2"],prerequisites:["Demand and Supply"]},
      {title:"Price Elasticity",chapter:"Part 2",difficulty:"Hard",topics:["PED formula","Revenue"],refs:["micro-guide.md · Unit 3"],prerequisites:["Demand and Supply"]},
      {title:"Historical Mercantilism",chapter:"Extra",difficulty:"Easy",topics:["History"],refs:["micro-guide.md · Appendix"],supplementary:true}
     ]
    })};
    if(data.task==="lesson")return {ok:true,content:JSON.stringify({sections:[{title:"Overview",text:"Study material for "+ctx.lesson.title+" from micro-guide.md."}]})};
    if(data.task==="test")return {ok:true,content:JSON.stringify({title:ctx.lesson.title+" test",questions:[
     {type:"single",prompt:"What happens to quantity demanded when price rises (ceteris paribus)?",options:["Falls","Rises","Doubles","Becomes negative"],correct:"Falls",marks:2,model:"Law of demand: higher price reduces quantity demanded."},
     {type:"calculation",prompt:"Compute equilibrium revenue when P=5 and Q=10.",marks:3,model:"5 * 10 = 50."}
    ]})};
    if(data.task==="mark"){
     if(window.p3FailMark){window.p3FailMark=false;return {ok:false,code:"AI_SERVICE_UNAVAILABLE",error:"Injected Phase 3 marking failure"};}
     return {ok:true,content:JSON.stringify({rows:[{key:ctx.questions[0].key,earned:3,feedback:"Exact revenue.",model:"5 * 10 = 50."}],strengths:["Correct demand law"],weaknesses:[],priorities:["Practise elasticity"],worked:"5 * 10 = 50"})};
    }
    return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected Phase 3 task"};
   };
  });
  await click('[data-library="newfolder"]');
  await visible("#folder-name");
  await page.locator("#folder-name").fill("Microeconomics Phase 3");
  await click("#folder-form button");
  await page.getByRole("heading",{name:"Microeconomics Phase 3",exact:true}).first().waitFor();
  await tab("documents");
  await page.locator("#folder-upload").setInputFiles({name:"micro-guide.md",mimeType:"text/markdown",buffer:Buffer.from("# Unit 1\nDemand and Supply\n# Unit 2\nConsumer Surplus\n# Unit 3\nPrice Elasticity\n# Appendix\nHistorical Mercantilism")});
  await page.waitForFunction(()=>state.files.length===1&&!busy);
  await tab("roadmap");
  await page.locator("#goal-examDate").fill("2026-11-30");
  await page.locator("#goal-studyTime").fill("2 hours/day");
  await page.locator("#goal-targetResult").fill("Distinction (80%+)");
  await page.locator("#notes").fill("Focus on Units 1-3; Appendix is supplementary only");
  await page.locator("#goal-completedTopics").fill("Basic graphing");
  await page.locator(".preferences summary").click();
  await page.locator('[data-preference="Worked examples"]').check();
  await click('[data-action="plan"]');
  await visible('[data-action="openlesson"]');
  await idle();
  const roadCall=await page.evaluate(()=>window.p3Calls.find(c=>c.task==="roadmap"));
  assert.equal(roadCall.context.examDate,"2026-11-30");
  assert.equal(roadCall.context.studyTime,"2 hours/day");
  assert.equal(roadCall.context.targetResult,"Distinction (80%+)");
  assert.equal(roadCall.context.pointers,"Focus on Units 1-3; Appendix is supplementary only");
  assert.equal(roadCall.context.completedTopics,"Basic graphing");
  assert.ok(roadCall.context.preferences.includes("Worked examples"));
  assert.ok((await page.locator("#main").innerText()).includes("Prerequisites: Demand and Supply"));
  assert.ok((await page.locator("#main").innerText()).includes("Supplementary"));
  assert.equal(await page.locator('[data-lesson-state="lesson-0"]').innerText(),"Not started");
  // Review and adjust generated roadmap before study begins.
  await page.locator("#roadmap-adjust summary").click();
  await page.locator('#roadmap-adjust [data-op="up"][data-i="2"]').click();
  assert.equal(await page.evaluate(()=>state.plan.lessons[1].title),"Price Elasticity");
  await page.locator("#new-lesson-title").fill("Market Failure");
  await page.locator("#new-lesson-topics").fill("Externalities, Public goods");
  await page.locator("#add-lesson-form button").click();
  assert.equal(await page.evaluate(()=>state.plan.lessons.length),5);
  await page.setViewportSize({width:360,height:800});
  assert.ok(await noOverflow(),"Phase 3 roadmap overflows at 360px");
  await page.setViewportSize({width:1280,height:900});
  // Reload must preserve the adjusted saved roadmap without regenerating.
  await page.reload();
  await visible('[data-action="openlesson"]');
  await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
  assert.equal(await page.evaluate(()=>state.plan.lessons[1].title),"Price Elasticity");
  assert.equal(await page.evaluate(()=>state.plan.lessons.length),5);
  // Skip lesson 1 (Price Elasticity) so continuation advances to lesson 2 (Consumer Surplus).
  await page.locator('[data-action="road"][data-op="skip"][data-i="1"]').click();
  assert.equal(await page.evaluate(()=>state.skipped.includes("lesson-1")),true);
  // Reinstall mock bridge after reload (no roadmap call allowed now).
  await page.evaluate(()=>{
   window.p3Calls=[];
   window.p3FailMark=true;
   window.requestFolioTutor=async ({data})=>{
    const ctx=JSON.parse(data.context);
    window.p3Calls.push({task:data.task,context:ctx});
    if(data.task==="lesson")return {ok:true,content:JSON.stringify({sections:[{title:"Overview",text:"Study material for "+ctx.lesson.title+" from micro-guide.md."}]})};
    if(data.task==="test")return {ok:true,content:JSON.stringify({title:ctx.lesson.title+" test",questions:[
     {type:"single",prompt:"What happens to quantity demanded when price rises (ceteris paribus)?",options:["Falls","Rises","Doubles","Becomes negative"],correct:"Falls",marks:2,model:"Law of demand."},
     {type:"calculation",prompt:"Compute equilibrium revenue when P=5 and Q=10.",marks:3,model:"5 * 10 = 50."}
    ]})};
    if(data.task==="mark"){
     if(window.p3FailMark){window.p3FailMark=false;return {ok:false,code:"AI_SERVICE_UNAVAILABLE",error:"Injected Phase 3 marking failure"};}
     return {ok:true,content:JSON.stringify({rows:[{key:ctx.questions[0].key,earned:3,feedback:"Exact revenue.",model:"5 * 10 = 50."}],strengths:["Correct"],weaknesses:[],priorities:["Review"],worked:"5 * 10 = 50"})};
    }
    return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected task after reload: "+data.task};
   };
  });
  // Open Lesson 0 -> Studying.
  await click('[data-action="openrecommended"]');
  await visible('[data-action="starttest"]');
  await idle();
  await tab("roadmap");
  assert.equal(await page.locator('[data-lesson-state="lesson-0"]').innerText(),"Studying");
  // Start assessment -> Assessment in progress.
  await click('[data-action="openlesson"][data-i="0"]');
  await visible('[data-action="starttest"]');
  await click('[data-action="starttest"]');
  await visible(".testhead");
  await idle();
  await tab("roadmap");
  assert.equal(await page.locator('[data-lesson-state="lesson-0"]').innerText(),"Assessment in progress");
  // Return to assessment, answer, submit -> Marking pending (distinguishable from Marked).
  await tab("assessments");
  await page.locator(".option").filter({hasText:"Falls"}).first().locator("input").check();
  await page.locator("textarea[data-key]").fill("50");
  await click('[data-action="submit"]');
  await visible("#attempt-picker");
  await idle();
  await tab("roadmap");
  assert.equal(await page.locator('[data-lesson-state="lesson-0"]').innerText(),"Marking pending");
  // Retry pending mark -> Marked.
  await tab("results");
  await click('[data-library="retry-mark"]');
  await idle();
  await tab("roadmap");
  assert.equal(await page.locator('[data-lesson-state="lesson-0"]').innerText(),"Marked");
  // Continue from Results skips skipped lesson-1 and opens lesson-2 (Consumer Surplus).
  await tab("results");
  await click('[data-library="next-lesson"]');
  await visible('[data-action="starttest"]');
  await idle();
  assert.match(await page.locator("#main").innerText(),/Consumer Surplus/);
  // Revisit earlier lesson (lesson-0) directly from roadmap.
  await tab("roadmap");
  await click('[data-action="openlesson"][data-i="0"]');
  await visible('[data-action="starttest"]');
  await idle();
  assert.match(await page.locator("#main").innerText(),/Demand and Supply/);
  assert.equal(await page.evaluate(()=>window.p3Calls.some(c=>c.task==="roadmap")),false);
  await home();
  results.push({name:"Phase 3 automatic course generation, roadmap adjustment, six lesson states, skip and continuation",status:"passed"});
  console.log("PASS Phase 3 automatic course generation and lesson progression");
 }
 assert.equal(await page.locator('.subject-card[data-id^="sds600"]').count(),0);
 assert.equal(await page.evaluate(()=>catalog.folders.some(f=>f.id==="sds600-study-materials")),false);
 assert.deepEqual(requests,[]);
 assert.deepEqual(errors,[]);
 console.log("PASS universal subject isolation and offline reload");
}catch(e){await page.screenshot({path:resolve(report,"universal-failure.png"),fullPage:true}).catch(()=>{});throw e;}
finally{
 await writeFile(resolve(report,"universal-results.json"),JSON.stringify({results,requests,errors},null,2));
 await browser.close();
}
