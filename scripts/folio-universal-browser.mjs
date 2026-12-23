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
   // Verify automatic classification, edit a document role and link the marking memorandum directly inside Documents.
   const pointersId=await page.evaluate(name=>state.files.find(f=>f.name===name).id,s.pointersName);
   const paperId=await page.evaluate(name=>state.files.find(f=>f.name===name).id,s.paperName);
   const memoId=await page.evaluate(name=>state.files.find(f=>f.name===name).id,s.memoName);
   const guideId=await page.evaluate(name=>state.files.find(f=>f.name===name).id,s.guideName);
   assert.equal(await page.evaluate(id=>catalog.files.find(f=>f.id===id).role,guideId),"Study guide");
   assert.equal(await page.evaluate(id=>catalog.files.find(f=>f.id===id).role,pointersId),"Exam pointers");
   assert.equal(await page.evaluate(id=>catalog.files.find(f=>f.id===id).role,paperId),"Previous examination");
   assert.equal(await page.evaluate(id=>catalog.files.find(f=>f.id===id).role,memoId),"Marking memorandum");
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
 {
  // Phase 4 acceptance: generate structured lessons across three substantially
  // different subjects (Statistics, Programming, Cloud Computing) using the
  // reusable safe renderer, interactive sliders/explorers/expandables and Start
  // Lesson Assessment without subject-specific hardcoding or HTML/JS execution.
  const phase4Subjects=[
   {
    name:"Statistics Phase 4",
    file:"stats-ci-anova.md",
    guide:"# Confidence Intervals and ANOVA\nMargin of error shrinks with sqrt(n). One-way ANOVA compares between-group and within-group variance.",
    lessonTitle:"Confidence Intervals & One-Way ANOVA",
    sections:[
     {kind:"explanation",title:"Why confidence intervals matter",text:"A confidence interval gives a plausible range for a population mean from a sample."},
     {kind:"definition",title:"Exam-ready definition",text:"Memorise the exact parameter-focused wording.",definition:{term:"95% Confidence Interval",meaning:"An interval procedure that captures the true population mean in 95% of repeated random samples."}},
     {kind:"application",title:"Practical application",text:"Used in quality control and clinical trials to quantify estimation uncertainty."},
     {kind:"formulas",title:"Core formula",text:"Multiply the critical value by the standard error.",math:"x̄ ± z · (s / √n)"},
     {kind:"symbols",title:"Formula symbols",text:"Each symbol has a specific role.",table:[["Symbol","Meaning"],["x̄","Sample mean"],["z","Critical z-score"],["s","Sample standard deviation"],["n","Sample size"]]},
     {kind:"simple_example",title:"Simple example",text:"With x̄ = 50, s = 10, n = 25, standard error is 10 / 5 = 2."},
     {kind:"worked_example",title:"Step-by-step worked example",text:"Follow every step carefully.",explorer:{title:"Compute a 95% CI",steps:[{label:"Standard error",detail:"SE = s / √n = 10 / √25 = 2.0",state:"SE = 2.0"},{label:"Margin of error",detail:"ME = 1.96 × 2.0 = 3.92",state:"ME = 3.92"},{label:"Interval bounds",detail:"50 ± 3.92 gives [46.08, 53.92]",state:"[46.08, 53.92]"}]}},
     {kind:"exam_example",title:"Exam-style ANOVA comparison",text:"Compare three group intervals before computing F.",visual:{type:"chart",title:"95% Group Mean Intervals",kind:"interval",xLabel:"Score",points:[{label:"Group A",value:72,low:68,high:76},{label:"Group B",value:81,low:77,high:85},{label:"Group C",value:75,low:71,high:79}]}},
     {kind:"visual",title:"Interactive margin of error",text:"Increase sample size n to observe the standard error shrink.",visual:{type:"slider",title:"Confidence Interval Width",controls:[{id:"s",label:"Std dev s",min:2,max:20,step:2,value:10},{id:"n",label:"Sample size n",min:4,max:100,step:1,value:25}],outputs:[{label:"Standard error",expr:"s / sqrt(n)",decimals:2},{label:"95% margin of error",expr:"1.96 * s / sqrt(n)",decimals:2}]}},
     {kind:"mistakes",title:"Common mistakes",text:"Do not say there is a 95% probability the fixed population mean moved into the interval."},
     {kind:"memory",title:"Memory technique",text:"Bigger n shrinks SE by square root of n: quadruple n to halve the error."},
     {kind:"summary",title:"Revision summary",text:"Report point estimate, margin of error, bounds and context.",expandables:[{title:"What if population σ is unknown?",body:"Use the t-distribution with df = n − 1 instead of z."}]}
    ],
    expectVisuals:["chart","slider"],
    sliderCheck:{varName:"n",newVal:"100",expectedOut:"1.00"}
   },
   {
    name:"Programming Phase 4",
    file:"dsa-trees-stacks.md",
    guide:"# Stacks and Binary Search Trees\nA stack is LIFO. A BST places smaller keys in the left subtree and larger keys in the right subtree.",
    lessonTitle:"Stacks & Binary Search Trees",
    sections:[
     {kind:"explanation",title:"How stacks and BSTs organise data",text:"Stacks control call frames; binary search trees enable ordered logarithmic lookup. Safe literal: <img src=x onerror=window.__p4xss=1>"},
     {kind:"definition",title:"Binary Search Tree",text:"Ordering invariant holds at every node.",definition:{term:"BST Invariant",meaning:"Every key in the left subtree is strictly less than the node key; every key in the right subtree is strictly greater."}},
     {kind:"visual",title:"Stack frame layout",text:"Push and pop operate on TOP.",visual:{type:"diagram",title:"Call Stack",layout:"stack",nodes:[{id:"f3",label:"search(3)",detail:"active frame"},{id:"f2",label:"search(8)",detail:"caller"},{id:"f1",label:"main()",detail:"entry"}]}},
     {kind:"worked_example",title:"Binary tree structure",text:"Trace left/right branches from root 8.",visual:{type:"tree",title:"Binary Search Tree",root:{label:"8",children:[{label:"3",edge:"L",children:[{label:"1",edge:"L"},{label:"6",edge:"R"}]},{label:"10",edge:"R",children:[{label:"14",edge:"R"}]}]}}},
     {kind:"programming",title:"Python search implementation",text:"Iterative BST search avoids recursion stack overhead.",code:"def contains(node, target):\n  while node:\n    if target == node.val: return True\n    node = node.left if target < node.val else node.right\n  return False",output:"True",explorer:{title:"Trace contains(root, 6)",steps:[{label:"Start at root",detail:"6 < 8 so move left.",state:"node = 8 -> left"},{label:"Visit 3",detail:"6 > 3 so move right.",state:"node = 3 -> right"},{label:"Found 6",detail:"6 == 6 returns True.",state:"return True"}]}},
     {kind:"mistakes",title:"Common mistakes",text:"Checking only immediate children does not guarantee global BST validity."},
     {kind:"summary",title:"Revision summary",text:"Balanced BST lookup is O(log n); skewed BST degrades to O(n).",expandables:[{title:"Why use iterative search?",body:"It uses O(1) auxiliary space instead of O(h) call-stack frames."}]}
    ],
    expectVisuals:["diagram","tree"],
    explorerNext:"node = 3 -> right"
   },
   {
    name:"Cloud Computing Phase 4",
    file:"cloud-vpc-iam.md",
    guide:"# VPC Architecture, IAM and Multi-AZ Availability\nRequests enter an ALB in a public subnet and route to private subnets. Explicit IAM Deny overrides Allow.",
    lessonTitle:"VPC Routing, IAM Evaluation & Availability",
    sections:[
     {kind:"explanation",title:"Layered cloud isolation",text:"Separate public ingress from private compute tiers and enforce least-privilege IAM policies."},
     {kind:"definition",title:"Explicit Deny Rule",text:"Default deny applies unless explicitly allowed.",definition:{term:"IAM Policy Evaluation",meaning:"An explicit Deny always overrides any Allow across identity, resource and SCP policies."}},
     {kind:"visual",title:"Multi-tier VPC architecture",text:"Traffic flows through the load balancer to private instances.",visual:{type:"diagram",title:"AWS VPC Service Flow",layout:"architecture",nodes:[{id:"alb",label:"Application LB",group:"Public Subnet",detail:"TLS 443"},{id:"app",label:"App Service",group:"Private Subnet",detail:"Port 8080"},{id:"db",label:"RDS Primary",group:"Data Subnet",detail:"Encrypted"}],edges:[{from:"alb",to:"app",label:"HTTPS forward"},{from:"app",to:"db",label:"SQL via SG"}]}},
     {kind:"worked_example",title:"IAM decision flow",text:"Evaluate explicit denies before allows.",visual:{type:"flowchart",title:"IAM Evaluation Flowchart",nodes:[{id:"s",label:"Incoming API call",shape:"start"},{id:"d1",label:"Explicit Deny?",shape:"decision"},{id:"d2",label:"Explicit Allow?",shape:"decision"},{id:"ok",label:"Allow request",shape:"end"},{id:"no",label:"Deny request",shape:"end"}],edges:[{from:"s",to:"d1"},{from:"d1",to:"no",label:"Yes"},{from:"d1",to:"d2",label:"No"},{from:"d2",to:"ok",label:"Yes"},{from:"d2",to:"no",label:"No"}]}},
     {kind:"application",title:"Role permission matrix",text:"Compare actions across service roles.",visual:{type:"matrix",title:"IAM Role × Action Matrix",rowLabels:["ReadOnly","Deployer"],colLabels:["s3:Get","s3:Put","iam:*"],rows:[["Allow","Deny","Deny"],["Allow","Allow","Deny"]]}},
     {kind:"exam_example",title:"Release lifecycle timeline",text:"Trace blue/green deployment stages.",visual:{type:"timeline",title:"Deployment Pipeline",events:[{marker:"Phase 1",title:"Build & Scan",detail:"Package immutable image and verify SBOM."},{marker:"Phase 2",title:"Canary Shift",detail:"Route 10% traffic and inspect error alarms."},{marker:"Phase 3",title:"Full Cutover",detail:"Promote green fleet and retain rollback target."}]}},
     {kind:"visual",title:"Multi-AZ availability calculator",text:"Combine independent AZ availability.",visual:{type:"slider",title:"Composite Availability",controls:[{id:"a",label:"Single-AZ availability",min:0.9,max:0.99,step:0.01,value:0.95},{id:"k",label:"Availability zones",min:1,max:4,step:1,value:2}],outputs:[{label:"Combined uptime %",expr:"(1 - (1 - a) ^ k) * 100",unit:"%",decimals:2}]}},
     {kind:"summary",title:"Revision summary",text:"Keep databases private, enforce explicit denies, and replicate across AZs."}
    ],
    expectVisuals:["diagram","flowchart","matrix","timeline","slider"],
    sliderCheck:{varName:"k",newVal:"3",expectedOut:"99.99 %"},
    forbidChart:true
   }
  ];
  for(const subj of phase4Subjects){
   await page.evaluate(s=>{
    window.__p4xss=undefined;
    window.p4Calls=[];
    window.requestFolioTutor=async({data})=>{
     const ctx=JSON.parse(data.context);
     window.p4Calls.push({task:data.task,context:ctx});
     if(data.task==="roadmap")return {ok:true,content:JSON.stringify({subject:s.name,format:"Phase 4 structured course",lessons:[{title:s.lessonTitle,chapter:"Unit 1",difficulty:"Intermediate",topics:[s.lessonTitle],refs:[s.file]}]})};
     if(data.task==="lesson")return {ok:true,content:JSON.stringify({sections:s.sections})};
     if(data.task==="test")return {ok:true,content:JSON.stringify({title:s.lessonTitle+" assessment",questions:[
      {type:"single",prompt:"Check understanding of "+s.lessonTitle,options:["Correct option","Distractor 1","Distractor 2","Distractor 3"],correct:"Correct option",marks:2,model:"Verified explanation."},
      ...(s.file==="stats-ci-anova.md"?[{type:"calculation",prompt:"Calculate the standard error when s = 10 and n = 25.",marks:2,correct:2,model:"SE = 10 / sqrt(25) = 2."}]:[])
     ]})};
     return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected Phase 4 task: "+data.task};
    };
   },subj);
   await click('[data-library="newfolder"]');
   await visible("#folder-name");
   await page.locator("#folder-name").fill(subj.name);
   await click("#folder-form button");
   await page.getByRole("heading",{name:subj.name,exact:true}).first().waitFor();
   await tab("documents");
   await page.locator("#folder-upload").setInputFiles({name:subj.file,mimeType:"text/markdown",buffer:Buffer.from(subj.guide)});
   await page.waitForFunction(()=>state.files.length===1&&!busy);
   await tab("roadmap");
   await click('[data-action="plan"]');
   await visible('[data-action="openlesson"]');
   await idle();
   await click('[data-action="openlesson"][data-i="0"]');
   await visible('[data-action="starttest"]');
   await idle();
   assert.equal(await page.evaluate(()=>window.__p4xss),undefined,"AI text must never execute HTML/JS");
   for(const vType of subj.expectVisuals)
    assert.ok(await page.locator('[data-visual="'+vType+'"]').count()>=1,subj.name+" missing visual: "+vType);
   if(subj.forbidChart)
    assert.equal(await page.locator('[data-visual="chart"]').count(),0,"Non-statistical subject should not force statistical charts");
   assert.ok(await page.locator(".edu-def").count()>=1,subj.name+" missing definition component");
   if(subj.sliderCheck){
    const slider=page.locator('input[data-slider][data-var="'+subj.sliderCheck.varName+'"]').first();
    await slider.fill(subj.sliderCheck.newVal);
    await slider.dispatchEvent("input");
    assert.ok((await page.locator(".edu-outputs").first().innerText()).includes(subj.sliderCheck.expectedOut),subj.name+" slider output did not update");
   }
   if(subj.explorerNext){
    await page.locator('.edu-explorer [data-action="step"][data-d="1"]').first().click();
    assert.ok((await page.locator(".edu-state").first().innerText()).includes(subj.explorerNext));
    await page.locator(".edu-more summary").first().click();
    assert.equal(await page.locator(".edu-more").first().evaluate(el=>el.open),true);
   }
   // Mobile 360px layout check on structured educational lesson.
   await page.setViewportSize({width:360,height:800});
   assert.ok(await noOverflow(),subj.name+" structured lesson overflows at 360px");
   await page.screenshot({path:resolve(report,"phase4-"+subj.file.replace(/[^a-z0-9]/gi,"-")+"-360.png"),fullPage:true});
   await page.setViewportSize({width:1280,height:900});
   // Start Lesson Assessment must work without auto-submitting or showing solutions.
   assert.equal(await page.locator('[data-action="starttest"]').innerText(),"Start Lesson Assessment");
   await click('[data-action="starttest"]');
   await visible(".testhead");
   await idle();
   assert.equal(await page.evaluate(()=>Object.keys(state.results).length),0);
   assert.ok(!(await page.locator("#main").innerText()).includes("Verified explanation."));
   // Reload preserves the saved structured lesson cleanly without regenerating.
   await tab("roadmap");
   await page.reload();
   await visible('[data-action="openlesson"]');
   await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
   await click('[data-action="openlesson"][data-i="0"]');
   await visible('[data-action="starttest"]');
   for(const vType of subj.expectVisuals)
    assert.ok(await page.locator('[data-visual="'+vType+'"]').count()>=1,subj.name+" visual lost after reload: "+vType);
   if(subj.file==="stats-ci-anova.md"){
    // Section 30: verify non-SDS600 Statistics fixture end-to-end through backup, offline local MCQ + calculation marking, and reload recovery.
    await click('[data-action="starttest"]');
    await visible(".testhead");
    await idle();
    await page.locator('input[data-key="q1"][value="Correct option"]').check();
    await page.locator('textarea[data-key="q2"]').fill("2");
    const statsBackup=await download('[data-library="download-draft"]');
    assert.deepEqual(statsBackup.answers,{q1:"Correct option",q2:"2"});
    await click('[data-action="submit"]');
    await visible("#attempt-picker");
    await idle();
    const statsAttempt=await download('[data-library="export-attempt"]');
    assert.equal(statsAttempt.result.earned,4);
    assert.equal(statsAttempt.result.markedMax,4);
    assert.equal(statsAttempt.result.max,4);
    await page.reload();
    await visible("#attempt-picker");
    await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
    assert.deepEqual(await download('[data-library="export-attempt"]'),statsAttempt);
   }
   await home();
  }
  results.push({name:"Phase 4 universal AI teaching engine and adaptive structured renderer across Statistics, Programming and Cloud Computing",status:"passed"});
  console.log("PASS Phase 4 universal AI teaching engine across three subjects");
 }
 {
  // Phase 5 acceptance: generate an assessment for an unfamiliar subject, verify
  // reject-and-regenerate on disguised theory, MCQ-only theory (radio + checkbox),
  // practical written calculation & indented programming fields, mark consistency,
  // answered/remaining/completion progress, hidden keys, no mid-assessment regen,
  // partial submission + local MCQ scoring, and training vs simulation distinction.
  await page.evaluate(()=>{
   window.p5Calls=[];
   window.requestFolioTutor=async({data})=>{
    const ctx=JSON.parse(data.context);
    window.p5Calls.push({task:data.task,retryReason:ctx.retryReason||""});
    if(data.task==="roadmap")return {ok:true,content:JSON.stringify({subject:"Cost Accounting & Scripting",format:"Phase 5 exam prep",lessons:[{title:"Break-Even Analysis & Cost Scripts",chapter:"Unit 1",difficulty:"Intermediate",topics:["Contribution margin","Break-even","Cost script"],refs:["cost-guide.md"]}]})};
    if(data.task==="lesson")return {ok:true,content:JSON.stringify({sections:[{kind:"explanation",title:"Contribution margin",text:"Contribution margin equals selling price minus variable cost per unit."}]})};
    if(data.task==="test"){
     if(window.p5Calls.filter(c=>c.task==="test").length===1)
      return {ok:true,content:JSON.stringify({title:"Invalid draft",questions:[{type:"calculation",prompt:"Define contribution margin.",marks:2}]})};
     return {ok:true,content:JSON.stringify({
      title:"Break-Even Assessment",totalMarks:14,
      questions:[
       {type:"single",prompt:"Which statement correctly defines contribution margin?",options:["Fixed cost minus sales","Selling price minus variable cost per unit","Total revenue plus fixed cost","Net profit divided by units"],correct:"Selling price minus variable cost per unit",marks:2,model:"P5_SECRET_Q1: Price minus variable cost contributes toward fixed costs."},
       {type:"multi",prompt:"Select both assumptions of basic CVP break-even analysis.",options:["Selling price per unit is constant","Variable cost per unit changes randomly","Fixed cost stays constant in the relevant range","Inventory doubles every period"],correct:["Selling price per unit is constant","Fixed cost stays constant in the relevant range"],marks:2,model:"P5_SECRET_Q2: Basic CVP assumes constant unit price and fixed costs."},
       {prompt:"Mixed scenario: unit price is 80, variable cost is 50, fixed costs are 4500.",marks:5,parts:[
        {type:"single",prompt:"What does print(80 - 50) output in Python?",options:["80","50","30","130"],correct:"30",marks:2,model:"P5_SECRET_Q3A: 80 minus 50 prints 30."},
        {type:"calculation",prompt:"Calculate the break-even volume in units.",marks:3,correct:150,model:"P5_SECRET_Q3B: 4500 / 30 = 150 units."}
       ]},
       {type:"single",prompt:"Identify the syntax error in: def cm(p, v) return p - v",options:["Parameters cannot use single letters","Subtraction requires math.sub","Division is required","Missing colon after the parameter list"],correct:"Missing colon after the parameter list",marks:1,model:"P5_SECRET_Q4: Python function headers end with a colon."},
       {type:"programming",prompt:"Write a Python function break_even(fixed, price, var_cost) returning break-even units.",marks:4}
      ]
     })};
    }
    if(data.task==="mark"){
     assert_mark:{
      const q=ctx.questions[0];
      if(ctx.questions.length!==1||q.type!=="programming")return {ok:false,code:"AI_RESPONSE_INVALID",error:"Expected only practical programming leaf"};
      return {ok:true,content:JSON.stringify({rows:[{key:q.key,earned:4,feedback:"Clean indented Python function.",model:"def break_even(fixed, price, var_cost):\n    return fixed / (price - var_cost)"}],strengths:["Correct formula and indentation"],weaknesses:[],priorities:["Review syntax errors"],worked:"def cm(p, v):\n    return p - v"})};
     }
    }
    return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected Phase 5 task: "+data.task};
   };
  });
  await click('[data-library="newfolder"]');
  await visible("#folder-name");
  await page.locator("#folder-name").fill("Cost Accounting & Scripting");
  await click("#folder-form button");
  await page.getByRole("heading",{name:"Cost Accounting & Scripting",exact:true}).first().waitFor();
  await tab("documents");
  await page.locator("#folder-upload").setInputFiles({name:"cost-guide.md",mimeType:"text/markdown",buffer:Buffer.from("# Cost Accounting\nContribution margin = Price - Variable cost. Break-even = Fixed / Contribution margin.")});
  await page.waitForFunction(()=>state.files.length===1&&!busy);
  await tab("roadmap");
  await click('[data-action="plan"]');
  await visible('[data-action="openlesson"]');
  await idle();
  await click('[data-action="openlesson"][data-i="0"]');
  await visible('[data-action="starttest"]');
  await idle();
  await click('[data-action="starttest"]');
  await visible(".testhead");
  await idle();
  // Verify reject-and-regenerate ran automatically once with retryReason.
  const testCalls=await page.evaluate(()=>window.p5Calls.filter(c=>c.task==="test"));
  assert.equal(testCalls.length,2,"Expected 1 automatic regeneration after invalid assessment");
  assert.match(testCalls[1].retryReason,/Theory must/);
  // Verify assessment UI: title, total marks, training badge, question numbers, mark consistency, hidden keys.
  assert.ok((await page.locator(".hero").innerText()).includes("Lesson 1 · Break-Even Analysis & Cost Scripts"));
  assert.match(await page.locator(".testhead").innerText(),/5 questions · 14 marks/);
  assert.equal(await page.locator('[data-assessment-mode="training"]').count(),1);
  const mainBefore=await page.locator("#main").innerText();
  for(const secret of ["P5_SECRET_Q1","P5_SECRET_Q2","P5_SECRET_Q3A","P5_SECRET_Q3B","P5_SECRET_Q4"])
   assert.ok(!mainBefore.includes(secret),"Answer explanation leaked before submission: "+secret);
  const markSum=await page.evaluate(()=>{
   const qs=Array.from(document.querySelectorAll(".question"));
   const topSum=qs.reduce((n,q)=>n+Number(q.querySelector(".row .marks").textContent.match(/\d+/)[0]),0);
   const q3Sub=Array.from(qs[2].querySelectorAll(".subpart .marks")).reduce((n,m)=>n+Number(m.textContent.match(/\d+/)[0]),0);
   const q3Top=Number(qs[2].querySelector(".row .marks").textContent.match(/\d+/)[0]);
   return {count:qs.length,topSum,q3Sub,q3Top};
  });
  assert.deepEqual(markSum,{count:5,topSum:14,q3Sub:5,q3Top:5});
  // Theory uses radios/checkboxes only; only the 2 practical leaves use textareas.
  assert.equal(await page.locator("textarea[data-key]").count(),2);
  assert.equal(await page.locator('input[type="radio"][data-key="q1"]').count(),4);
  assert.equal(await page.locator('input[type="checkbox"][data-key="q2"]').count(),4);
  assert.equal(await page.locator('input[type="radio"][data-key="q3.p1"]').count(),4);
  assert.equal(await page.locator('input[type="radio"][data-key="q4"]').count(),4);
  assert.equal(await page.locator('textarea[data-key="q5"]').getAttribute("spellcheck"),"false");
  assert.match(await page.locator("#tally").innerText(),/0\s*\/\s*5 answered/);
  assert.equal(await page.locator("#remaining").innerText(),"5 remaining · 0% complete");
  // Enter partial answers (leave Q4 unanswered) with leading newline & 4-space indented Python code.
  const indentedCode="\ndef break_even(fixed, price, var_cost):\n    return fixed / (price - var_cost)\n";
  await page.locator('.option').filter({hasText:"Selling price minus variable cost per unit"}).locator("input").check();
  await page.locator('.option').filter({hasText:"Selling price per unit is constant"}).locator("input").check();
  await page.locator('.option').filter({hasText:"Fixed cost stays constant in the relevant range"}).locator("input").check();
  await page.locator('input[data-key="q3.p1"][value="30"]').check();
  await page.locator('textarea[data-key="q3.p2"]').fill("150");
  await page.locator('textarea[data-key="q5"]').fill(indentedCode);
  assert.match(await page.locator("#tally").innerText(),/4\s*\/\s*5 answered/);
  assert.equal(await page.locator("#remaining").innerText(),"1 remaining · 83% complete");
  // Mobile 360px check on Phase 5 assessment.
  await page.setViewportSize({width:360,height:800});
  assert.ok(await noOverflow(),"Phase 5 assessment overflows at 360px");
  await page.screenshot({path:resolve(report,"phase5-assessment-360.png"),fullPage:true});
  await page.setViewportSize({width:1280,height:900});
  // Reload while in progress must NOT regenerate questions and must preserve exact indentation & leading newline.
  await page.reload();
  await visible(".testhead");
  await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
  assert.equal(await page.locator('textarea[data-key="q5"]').inputValue(),indentedCode);
  assert.equal(await page.locator("#remaining").innerText(),"1 remaining · 83% complete");
  // Reinstall mock bridge only for marking (no test call permitted).
  await page.evaluate(()=>{
   window.p5PostReloadCalls=[];
   window.requestFolioTutor=async({data})=>{
    const ctx=JSON.parse(data.context);
    window.p5PostReloadCalls.push({task:data.task,keys:ctx.questions?.map(q=>q.key)||[]});
    if(data.task==="mark")return {ok:true,content:JSON.stringify({rows:[{key:ctx.questions[0].key,earned:4,feedback:"Indented Python function verified.",model:"def break_even(fixed, price, var_cost):\n    return fixed / (price - var_cost)"}],strengths:["Accurate break-even logic"],weaknesses:["Q4 unanswered"],priorities:["Review Python function syntax"],worked:"def cm(p, v):\n    return p - v"})};
    return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected post-reload task: "+data.task};
   };
  });
  await click('[data-action="submit"]');
  await visible("#attempt-picker");
  await idle();
  const postCalls=await page.evaluate(()=>window.p5PostReloadCalls);
  assert.equal(postCalls.some(c=>c.task==="test"),false,"Published assessment must never regenerate");
  assert.deepEqual(postCalls.filter(c=>c.task==="mark"),[{task:"mark",keys:["q5"]}],"Only practical non-objective leaf should go to AI marking");
  const p5Attempt=await download('[data-library="export-attempt"]');
  assert.equal(p5Attempt.answers.q5,indentedCode);
  assert.equal(p5Attempt.result.earned,13);
  assert.equal(p5Attempt.result.max,14);
  assert.equal(p5Attempt.result.markedMax,14);
  await home();
  // Verify authentic examination simulation badge on an imported non-training exam pack.
  const simPack={schema:"folio-pack-v1",subject:"Authentic Law Simulation",format:"Full written past paper",sources:[["Past paper","Exam"]],lessons:[{id:"l1",title:"Contracts",sections:[{title:"Overview",text:"Offer and acceptance."}],questions:[{id:"q1",type:"theory",prompt:"Discuss offer and acceptance.",marks:5}]}],mocks:[{id:"m1",title:"2025 Authentic Exam Paper",questions:[{id:"mq1",type:"theory",prompt:"Analyse consideration in contract law.",marks:10}]}]};
  await page.locator("#import-pack").setInputFiles({name:"authentic-law.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(simPack))});
  await page.waitForFunction(()=>document.body.dataset.surface==="teach"&&!busy);
  await tab("mock-exams");
  assert.ok((await page.locator("#main").innerText()).includes("Authentic examination simulation"));
  await click('[data-library="mock-paper"][data-index="0"]');
  await visible(".testhead");
  await idle();
  assert.equal(await page.locator('[data-assessment-mode="simulation"]').count(),1);
  assert.ok((await page.locator(".testmode").innerText()).includes("Authentic examination simulation"));
  await home();
  results.push({name:"Phase 5 assessment generation, MCQ-only theory, practical fields, mark consistency and simulation distinction",status:"passed"});
  console.log("PASS Phase 5 assessment generation across unfamiliar subject");
 }
 {
  // Phase 6 acceptance (Sections 17–19): independent answer persistence across
  // lessons, page refresh and subject switching, exact whitespace/indentation,
  // copy/TXT/JSON backups, restore confirmation (cancel + re-select same file +
  // confirm), accurate failed-save warnings when one key fails and another saves,
  // and immutable submission snapshots across retakes and reload.
  let dialogDecision="accept";
  const dialogMessages=[];
  page.removeAllListeners("dialog");
  page.on("dialog",d=>{
   dialogMessages.push(d.message());
   return dialogDecision==="dismiss"?d.dismiss():d.accept();
  });
  const installP6Mock=(subj,lessons)=>page.evaluate(({subj,lessons})=>{
   window.p6TestCalls=0;
   window.requestFolioTutor=async({data})=>{
    const ctx=JSON.parse(data.context);
    if(data.task==="roadmap")return {ok:true,content:JSON.stringify({subject:subj,format:"Phase 6 training",lessons:lessons.map(l=>({title:l.title,chapter:"Unit",difficulty:"Easy",topics:[l.title],refs:[l.ref]}))})};
    if(data.task==="lesson")return {ok:true,content:JSON.stringify({sections:[{kind:"explanation",title:ctx.lesson.title,text:"Grounded notes for "+ctx.lesson.title}]})};
    if(data.task==="test"){
     window.p6TestCalls++;
     const l=lessons.find(x=>x.title===ctx.lesson.title)||lessons[0];
     return {ok:true,content:JSON.stringify({title:l.title+" check",questions:l.questions})};
    }
    if(data.task==="mark"){
     return {ok:true,content:JSON.stringify({
      rows:ctx.questions.map(q=>({key:q.key,earned:q.marks,feedback:"Verified working for "+q.key,model:"Model "+q.key})),
      strengths:["Exact working"],weaknesses:[],priorities:["Practise next topic"],worked:"Done"
     })};
    }
    return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected Phase 6 task: "+data.task};
   };
  },{subj,lessons});
  const subjALessons=[
   {title:"Algorithms & Invariants",ref:"algo.md",questions:[
    {type:"single",prompt:"Which complexity describes binary search?",options:["O(1)","O(log n)","O(n)","O(n^2)"],correct:"O(log n)",marks:2,model:"Binary search halves the range each step."},
    {type:"multi",prompt:"Select both prerequisites for binary search.",options:["Sorted input","Random access","Prime length","Negative keys"],correct:["Sorted input","Random access"],marks:2,model:"Requires sorted indexable sequence."},
    {prompt:"Practical trace and coding.",marks:5,parts:[
     {type:"calculation",prompt:"Compute mid for low=3 and high=11.",marks:2,correct:7,model:"(3+11)/2 = 7."},
     {type:"programming",prompt:"Write Python binary_search(a, x).",marks:3}
    ]},
    {type:"single",prompt:"Which bound is tightest for linear scan?",options:["O(log n)","O(n)","O(n log n)","O(2^n)"],correct:"O(n)",marks:1,model:"Linear scan inspects up to n items."}
   ]},
   {title:"Recursion Trees",ref:"algo.md",questions:[
    {type:"single",prompt:"What stops infinite recursion?",options:["Base case","Global variable","Syntax error","Heap overflow"],correct:"Base case",marks:2,model:"A base case terminates recursion."},
    {type:"programming",prompt:"Write Python fact(n).",marks:3}
   ]}
  ];
  const subjBLessons=[
   {title:"Financial Ratios",ref:"fin.md",questions:[
    {type:"single",prompt:"Current ratio compares current assets to:",options:["Current liabilities","Fixed assets","Equity","Revenue"],correct:"Current liabilities",marks:2,model:"Liquidity ratio."},
    {type:"calculation",prompt:"Calculate current ratio for 1200 / 600.",marks:2,correct:2,model:"1200 / 600 = 2."}
   ]}
  ];
  try{
   // Create Subject A and open Lesson 0 and Lesson 1 assessments.
   await installP6Mock("Phase 6 Algorithms",subjALessons);
   await click('[data-library="newfolder"]');await visible("#folder-name");
   await page.locator("#folder-name").fill("Phase 6 Algorithms");
   await click("#folder-form button");
   await page.getByRole("heading",{name:"Phase 6 Algorithms",exact:true}).first().waitFor();
   const subjAId=new URLSearchParams(new URL(page.url()).hash.slice(1)).get("id");
   await tab("documents");
   await page.locator("#folder-upload").setInputFiles({name:"algo.md",mimeType:"text/markdown",buffer:Buffer.from("# Algorithms\nBinary search runs in O(log n) on sorted arrays. Recursion requires a base case.")});
   await page.waitForFunction(()=>state.files.length===1&&!busy);
   await tab("roadmap");await click('[data-action="plan"]');await visible('[data-action="openlesson"]');await idle();
   await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
   await click('[data-action="starttest"]');await visible(".testhead");await idle();
   const codeA="\ndef binary_search(a, x):\n    lo, hi = 0, len(a) - 1\n    return lo\n";
   await page.locator('input[data-key="q1"][value="O(log n)"]').check();
   await page.locator('input[data-key="q2"][value="Sorted input"]').check();
   await page.locator('input[data-key="q2"][value="Random access"]').check();
   await page.locator('textarea[data-key="q3.p1"]').fill("  7  ");
   await page.locator('textarea[data-key="q3.p2"]').fill(codeA);
   // Leave q4 intentionally unanswered to verify unanswered preservation.
   // Navigate to Lesson 1 in the same subject, answer it, and return to Lesson 0.
   await tab("roadmap");
   await click('[data-action="openlesson"][data-i="1"]');await visible('[data-action="starttest"]');await idle();
   await click('[data-action="starttest"]');await visible(".testhead");await idle();
   const codeL2="def fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)\n";
   await page.locator('input[data-key="q1"][value="Base case"]').check();
   await page.locator('textarea[data-key="q2"]').fill(codeL2);
   await tab("roadmap");
   await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
   await click('[data-action="starttest"]');await visible(".testhead");await idle();
   assert.equal(await page.locator('textarea[data-key="q3.p1"]').inputValue(),"  7  ");
   assert.equal(await page.locator('textarea[data-key="q3.p2"]').inputValue(),codeA);
   assert.equal(await page.locator('input[data-key="q1"][value="O(log n)"]').isChecked(),true);
   assert.equal(await page.locator('input[data-key="q2"][value="Sorted input"]').isChecked(),true);
   assert.equal(await page.locator('input[data-key="q2"][value="Random access"]').isChecked(),true);
   // Refresh page and verify every answer (including whitespace and indentation) survives verbatim.
   await page.reload();await visible(".testhead");await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
   assert.equal(await page.locator('textarea[data-key="q3.p1"]').inputValue(),"  7  ");
   assert.equal(await page.locator('textarea[data-key="q3.p2"]').inputValue(),codeA);
   assert.equal(await page.locator('input[data-key="q1"][value="O(log n)"]').isChecked(),true);
   assert.equal(await page.locator('input[data-key="q2"][value="Sorted input"]').isChecked(),true);
   assert.equal(await page.locator('input[data-key="q2"][value="Random access"]').isChecked(),true);
   // Switch to a second independent subject (Subject B), enter different answers, and return to Subject A.
   await home();
   await installP6Mock("Phase 6 Finance",subjBLessons);
   await click('[data-library="newfolder"]');await visible("#folder-name");
   await page.locator("#folder-name").fill("Phase 6 Finance");
   await click("#folder-form button");
   await page.getByRole("heading",{name:"Phase 6 Finance",exact:true}).first().waitFor();
   await tab("documents");
   await page.locator("#folder-upload").setInputFiles({name:"fin.md",mimeType:"text/markdown",buffer:Buffer.from("# Ratios\nCurrent ratio = current assets / current liabilities.")});
   await page.waitForFunction(()=>state.files.length===1&&!busy);
   await tab("roadmap");await click('[data-action="plan"]');await visible('[data-action="openlesson"]');await idle();
   await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
   await click('[data-action="starttest"]');await visible(".testhead");await idle();
   await page.locator('input[data-key="q1"][value="Current liabilities"]').check();
   await page.locator('textarea[data-key="q2"]').fill("2.0");
   await home();
   await click('.subject-card[data-id="'+subjAId+'"]');
   await page.getByRole("heading",{name:"Phase 6 Algorithms",exact:true}).first().waitFor();
   await tab("assessments");await visible(".testhead");
   assert.equal(await page.locator('textarea[data-key="q3.p1"]').inputValue(),"  7  ");
   assert.equal(await page.locator('textarea[data-key="q3.p2"]').inputValue(),codeA);
   assert.equal(await page.locator('input[data-key="q1"][value="O(log n)"]').isChecked(),true);
   // Verify Lesson 1 answers in Subject A also survived refresh and subject switching.
   await tab("roadmap");
   await click('[data-action="openlesson"][data-i="1"]');await visible('[data-action="starttest"]');await idle();
   await click('[data-action="starttest"]');await visible(".testhead");await idle();
   assert.equal(await page.locator('textarea[data-key="q2"]').inputValue(),codeL2);
   await tab("roadmap");
   await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
   await click('[data-action="starttest"]');await visible(".testhead");await idle();
   // Verify TXT download, JSON backup download, copy action, and restore confirmation (cancel + re-select same file + accept).
   const [txtDl]=await Promise.all([page.waitForEvent("download"),click('[data-library="download-txt"]')]);
   const txtContent=await readFile(await txtDl.path(),"utf8");
   assert.ok(txtContent.includes(codeA),"TXT backup must preserve exact code indentation");
   assert.ok(txtContent.includes("[Unanswered]"),"TXT backup must preserve unanswered marker");
   const jsonBackup=await download('[data-library="download-draft"]');
   assert.equal(jsonBackup.schema,"folio-draft-v1");
   assert.equal(jsonBackup.answers["q3.p2"],codeA);
   assert.equal(jsonBackup.answers.q4,"");
   await click('[data-action="backup"]');
   if(await page.locator("#drawer").isVisible()){
    assert.ok((await page.locator("#transcript textarea").inputValue()).includes(codeA));
    await click('[data-action="close"]');
   }
   await page.locator('textarea[data-key="q3.p2"]').fill("modified before restore");
   dialogDecision="dismiss";
   dialogMessages.length=0;
   const restoreFile={name:"folio-answers.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(jsonBackup))};
   const restorePrompt=page.waitForEvent("dialog");
   await page.locator("#restore-draft").setInputFiles(restoreFile);
   const restoreConfirmation=await restorePrompt;
   assert.match(restoreConfirmation.message(),/Replace this assessment/,"Restore must request confirmation");
   await page.waitForFunction(()=>document.querySelector("#restore-draft")?.value==="");
   assert.equal(await page.locator('textarea[data-key="q3.p2"]').inputValue(),"modified before restore","Cancelled restore must leave draft unchanged");
   dialogDecision="accept";
   await page.locator("#restore-draft").setInputFiles(restoreFile);
   await page.waitForFunction(v=>document.querySelector('textarea[data-key="q3.p2"]')?.value===v,codeA);
   // Verify failed-save warning: block one answer key, edit it (fails), edit another key (succeeds) -> header must still warn.
   await page.evaluate(()=>{
    const failKey=draftPrefix(currentTest())+"q3.p2";
    window.__p6OrigSet=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
     if(k===failKey)throw new DOMException("Quota exceeded","QuotaExceededError");
     return window.__p6OrigSet.call(this,k,v);
    };
   });
   const unsavedCode=codeA+"    # unsaved line\n";
   await page.locator('textarea[data-key="q3.p2"]').fill(unsavedCode);
   await page.locator('textarea[data-key="q3.p1"]').fill("7");
   assert.match(await page.locator("#saved").innerText(),/Save failed/);
   await page.locator("#write-recovery [role='alert']").waitFor({state:"visible"});
   await page.evaluate(()=>{Storage.prototype.setItem=window.__p6OrigSet;delete window.__p6OrigSet;});
   await page.locator('textarea[data-key="q3.p2"]').fill(codeA);
   await page.locator('textarea[data-key="q3.p1"]').fill("  7  ");
   await page.waitForFunction(()=>/saved on this device/i.test(document.querySelector("#saved").textContent));
   // Submit Attempt 1 -> Retake -> Submit Attempt 2 -> Verify Attempt 1 snapshot is completely immutable before and after reload.
   await installP6Mock("Phase 6 Algorithms",subjALessons);
   await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
   const attempt1=await download('[data-library="export-attempt"]');
   assert.equal(attempt1.answers["q3.p2"],codeA);
   assert.equal(attempt1.answers.q4,"");
   assert.equal(attempt1.result.earned,9);
   assert.equal(attempt1.result.max,10);
   await click('[data-library="retake"]');await visible(".testhead");await idle();
   const retakeCode="def binary_search(a, x):\n    return -1\n";
   await page.locator('textarea[data-key="q3.p2"]').fill(retakeCode);
   await page.locator('input[data-key="q4"][value="O(n)"]').check();
   await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
   assert.equal(await page.locator("#attempt-picker option").count(),2);
   const attempt2=await download('[data-library="export-attempt"]');
   assert.notEqual(attempt2.id,attempt1.id);
   assert.equal(attempt2.answers["q3.p2"],retakeCode);
   assert.equal(attempt2.answers.q4,"O(n)");
   assert.equal(attempt2.result.earned,10);
   await page.locator("#attempt-picker").selectOption(attempt1.id);
   assert.deepEqual(await download('[data-library="export-attempt"]'),attempt1);
   await page.reload();await visible("#attempt-picker");await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
   await page.locator("#attempt-picker").selectOption(attempt1.id);
   assert.deepEqual(await download('[data-library="export-attempt"]'),attempt1);
   await page.locator("#attempt-picker").selectOption(attempt2.id);
   assert.deepEqual(await download('[data-library="export-attempt"]'),attempt2);
   await home();
   results.push({name:"Phase 6 answer protection, refresh/lesson/subject recovery, TXT/JSON/copy backups, confirmation, failed-save warnings and immutable retakes",status:"passed"});
   console.log("PASS Phase 6 answer protection and immutable snapshots across subjects");
  }finally{
   page.removeAllListeners("dialog");
   page.on("dialog",d=>d.accept());
  }
 }
 {
  // Phase 7 acceptance (Sections 20–22): local offline MCQ marking with
  // incorrect-option explanations (without AI), practical pending-marking +
  // linked-memorandum retry without duplicates, model solutions & external
  // marking fallback, full 11-item Results breakdown, accurate pending vs
  // evaluated cumulative coverage, and rejecting old-attempt feedback
  // overwriting newer attempts.
  await page.evaluate(()=>{
   window.p7FailMark=true;
   window.p7MarkRequests=[];
   window.requestFolioTutor=async({data})=>{
    const ctx=JSON.parse(data.context);
    if(data.task==="roadmap")return {ok:true,content:JSON.stringify({subject:"Phase 7 Networking",format:"Phase 7 assessment",lessons:[{title:"IP Subnetting & Routing",chapter:"Unit 1",difficulty:"Intermediate",topics:["OSI layers","Routing protocols","Subnetting"],refs:["net-paper.txt"]}]})};
    if(data.task==="lesson")return {ok:true,content:JSON.stringify({sections:[{kind:"explanation",title:"Routing Basics",text:"Layer 3 routes IP packets using protocols like OSPF and BGP."}]})};
    if(data.task==="test"){
     const paper=ctx.papers?.[0]?.id;
     return {ok:true,content:JSON.stringify({
      title:"Routing & Subnetting Assessment",
      questions:[
       {origin:"Original exam question",source:"net-paper.txt · Q1",paperId:paper,type:"single",prompt:"Which OSI layer performs IP packet routing?",options:["Network","Transport","Physical","Session"],correct:"Network",marks:2,model:"IP routing operates at Layer 3 (Network).",distractors:{Transport:"Transport handles end-to-end segments, not hop-by-hop routing.",Physical:"Physical only transmits raw bits.",Session:"Session manages dialogue state."}},
       {origin:"Original exam question",source:"net-paper.txt · Q2",paperId:paper,type:"multi",prompt:"Select both dynamic routing protocols.",options:["OSPF","BGP","SMTP","DNS"],correct:["OSPF","BGP"],marks:2,model:"OSPF and BGP exchange routing tables.",distractors:{SMTP:"SMTP transfers email messages.",DNS:"DNS resolves domain names."}},
       {origin:"Original exam question",source:"net-paper.txt · Q3",paperId:paper,prompt:"Subnetting calculation and Python helper.",marks:6,parts:[
        {type:"calculation",prompt:"How many usable host addresses exist in a /30 subnet?",marks:2,correct:2,model:"2^(32-30) - 2 = 2 usable hosts."},
        {type:"programming",prompt:"Write Python usable_hosts(prefix) returning usable IPv4 hosts.",marks:4,model:"def usable_hosts(prefix):\n    return max(0, (1 << (32 - prefix)) - 2)"}
       ]}
      ]
     })};
    }
    if(data.task==="mark"){
     window.p7MarkRequests.push({keys:ctx.questions.map(q=>q.key),sources:ctx.sources||"",answers:ctx.answers});
     if(window.p7FailMark)return {ok:false,code:"AI_SERVICE_UNAVAILABLE",error:"Simulated offline marking outage"};
     const ans=ctx.answers["q3.p2"]||"";
     const full=ans.includes("(1 << (32 - prefix)) - 2");
     return {ok:true,content:JSON.stringify({
      rows:[{key:"q3.p2",earned:full?4:2.5,feedback:full?"Full marks: correct host count formula and boundary handling.":"Method mark (2.5/4): valid function structure; deduct 1.5 for omitting the -2 network/broadcast adjustment.",model:"def usable_hosts(prefix):\n    return max(0, (1 << (32 - prefix)) - 2)"}],
      strengths:[full?"Exact IPv4 host calculation":"Clear function signature"],
      weaknesses:full?[]:["Forgot to subtract network and broadcast addresses"],
      priorities:[full?"Proceed to CIDR aggregation":"Review subnet host formula 2^(32-p)-2"],
      worked:"For /30: 2^2 - 2 = 2 usable hosts."
     })};
    }
    return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected Phase 7 task: "+data.task};
   };
  });
  await click('[data-library="newfolder"]');await visible("#folder-name");
  await page.locator("#folder-name").fill("Phase 7 Networking");
  await click("#folder-form button");
  await page.getByRole("heading",{name:"Phase 7 Networking",exact:true}).first().waitFor();
  await tab("documents");
  await page.locator("#folder-upload").setInputFiles([
   {name:"net-paper.txt",mimeType:"text/plain",buffer:Buffer.from("Previous examination: Q1 OSI routing layer. Q2 Routing protocols. Q3 /30 subnet usable hosts and usable_hosts(prefix).")},
   {name:"net-memo.txt",mimeType:"text/plain",buffer:Buffer.from("MEMO_MARKER_P7: Award 2.5 method marks for valid function structure; full 4 marks for subtracting network and broadcast addresses.")}
  ]);
  await page.waitForFunction(()=>state.files.length===2&&!busy);
  const paperId=await page.evaluate(()=>state.files.find(f=>f.name==="net-paper.txt")?.id);
  const memoId=await page.evaluate(()=>state.files.find(f=>f.name==="net-memo.txt")?.id);
  assert.ok(paperId&&memoId);
  await page.locator('select[data-file="'+paperId+'"]').selectOption("Previous examination");
  await page.locator('select[data-memo="'+memoId+'"]').selectOption(paperId);
  await tab("roadmap");await click('[data-action="plan"]');await visible('[data-action="openlesson"]');await idle();
  await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
  await click('[data-action="starttest"]');await visible(".testhead");await idle();
  const partialCode="def usable_hosts(prefix):\n    return 1 << (32 - prefix)\n";
  await page.locator('input[data-key="q1"][value="Transport"]').check();
  await page.locator('input[data-key="q2"][value="OSPF"]').check();
  await page.locator('input[data-key="q2"][value="SMTP"]').check();
  await page.locator('textarea[data-key="q3.p1"]').fill("2");
  await page.locator('textarea[data-key="q3.p2"]').fill(partialCode);
  await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
  const reqsAfterFirst=await page.evaluate(()=>window.p7MarkRequests);
  assert.equal(reqsAfterFirst.length,1);
  assert.deepEqual(reqsAfterFirst[0].keys,["q3.p2"],"AI must only receive unresolved practical rows, never MCQs");
  assert.ok(reqsAfterFirst[0].sources.includes("MEMO_MARKER_P7"),"Linked marking memorandum must be passed to practical marking");
  const att1Partial=await download('[data-library="export-attempt"]');
  assert.deepEqual(att1Partial.result.rows.map(r=>r.earned),[0,0,2,null]);
  assert.equal(att1Partial.result.markedMax,6);
  assert.equal(att1Partial.result.max,10);
  const partialText=await page.locator("#main").innerText();
  assert.match(partialText,/2 \/ 6 marked points · 33% provisional · 4 marks await review/);
  assert.match(partialText,/6 of 10 possible marks reviewed \(4 pending\)/);
  await visible('[data-library="export-attempt"]');
  await visible('[data-library="export-marking-text"]');
  await visible('[data-library="retry-mark"]');
  await page.locator(".review details").evaluateAll(ds=>ds.forEach(d=>{d.open=true;}));
  const reviewPartial=await page.locator(".review").innerText();
  assert.ok(reviewPartial.includes("Transport handles end-to-end segments"),"Single MCQ distractor explanation must display");
  assert.ok(reviewPartial.includes("SMTP transfers email messages"),"Multi MCQ distractor explanation must display");
  assert.ok(reviewPartial.includes("Missed: BGP"),"Multi MCQ missed option must display");
  assert.ok(reviewPartial.includes("Correct answer\nNetwork"),"Correct answer must display explicitly");
  assert.ok(reviewPartial.includes("Question context\nSubnetting calculation and Python helper."),"Subquestion parent stem must display");
  assert.ok(reviewPartial.includes("Model solution\ndef usable_hosts(prefix):"),"Available worked model solution must display while pending");
  await page.evaluate(()=>{window.p7FailMark=false;});
  await click('[data-library="retry-mark"]');await idle();
  await page.waitForFunction(()=>document.querySelector(".score")?.textContent.includes("4.5 / 10"));
  assert.equal(await page.locator("#attempt-picker option").count(),1,"Retrying pending marks must not create a duplicate submission");
  const att1Full=await download('[data-library="export-attempt"]');
  assert.equal(att1Full.id,att1Partial.id);
  assert.deepEqual(att1Full.answers,att1Partial.answers);
  assert.deepEqual(att1Full.result.rows.map(r=>r.earned),[0,0,2,2.5]);
  assert.equal(att1Full.result.markedMax,10);
  await page.locator(".review details").evaluateAll(ds=>ds.forEach(d=>{d.open=true;}));
  const fullMain=await page.locator("#main").innerText();
  for(const expected of ["4.5 / 10","10 of 10 possible marks reviewed","Feedback & reason for deduction","Method mark (2.5/4)","Strengths","Weaknesses to revisit","Recommended revision","Forgot to subtract network and broadcast addresses","Revise Q1"])
   assert.ok(fullMain.includes(expected),"Missing Phase 7 Results item: "+expected);
  await click('[data-library="retake"]');await visible(".testhead");await idle();
  await page.locator('input[data-key="q1"][value="Network"]').check();
  await page.locator('input[data-key="q2"][value="SMTP"]').uncheck();
  await page.locator('input[data-key="q2"][value="BGP"]').check();
  await page.locator('textarea[data-key="q3.p2"]').fill("def usable_hosts(prefix):\n    return max(0, (1 << (32 - prefix)) - 2)\n");
  await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
  await page.waitForFunction(()=>document.querySelector(".score")?.textContent.includes("10 / 10"));
  assert.equal(await page.locator("#attempt-picker option").count(),2);
  const att2=await download('[data-library="export-attempt"]');
  assert.notEqual(att2.id,att1Full.id);
  assert.equal(att2.result.earned,10);
  const oldFeedbackForA1={schema:"folio-feedback-v1",attemptId:att1Full.id,rows:att1Full.result.rows.map(r=>({key:r.key,earned:r.key==="q3.p2"?1:r.earned,feedback:"Old attempt external review",model:r.model||"Model"})),strengths:["Old strength"],weaknesses:["Old weakness"],priorities:["Old priority"],worked:""};
  await page.locator("#import-feedback").setInputFiles({name:"old-feedback.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(oldFeedbackForA1))});
  await page.getByRole("alert").filter({hasText:"Feedback must match this submission ID"}).waitFor();
  assert.deepEqual(await download('[data-library="export-attempt"]'),att2);
  await page.locator("#attempt-picker").selectOption(att1Full.id);
  await page.locator("#import-feedback").setInputFiles({name:"old-feedback.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(oldFeedbackForA1))});
  await page.waitForFunction(()=>document.querySelector(".review")?.textContent.includes("Old attempt external review"));
  assert.match(await page.locator(".caption").filter({hasText:"Cumulative marked points"}).innerText(),/10 \/ 10 marked points/);
  await page.reload();await visible("#attempt-picker");await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
  assert.match(await page.locator(".caption").filter({hasText:"Cumulative marked points"}).innerText(),/10 \/ 10 marked points/);
  await page.locator("#attempt-picker").selectOption(att2.id);
  assert.deepEqual(await download('[data-library="export-attempt"]'),att2);
  await page.locator("#attempt-picker").selectOption(att1Full.id);
  const badMcqFeedback={...oldFeedbackForA1,rows:oldFeedbackForA1.rows.map(r=>r.key==="q1"?{...r,earned:2}:r)};
  await page.locator("#import-feedback").setInputFiles({name:"bad-mcq.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(badMcqFeedback))});
  await page.getByRole("alert").filter({hasText:"conflicts with a protected mark"}).waitFor();
  await home();
  results.push({name:"Phase 7 offline MCQ marking with distractor explanations, practical pending-mark retry + linked memo, model solutions/external fallback, full results breakdown, coverage and historical feedback isolation",status:"passed"});
  console.log("PASS Phase 7 marking, feedback, coverage and historical isolation");
 }
 {
  // Phase 8 acceptance: contextual per-subject tutor chat (subject/lesson/results/weaknesses/preferences + structured content + navigation actions),
  // adaptive revision strictly from real marked results without invented stats, and non-statistics subject-matched exam preparation modes.
  const installP8Bridge=()=>page.evaluate(()=>{
   window.p8Calls=window.p8Calls||[];
   if(window.p8BadQuickOnce===undefined)window.p8BadQuickOnce=true;
   window.requestFolioTutor=async({data})=>{
    const ctx=JSON.parse(data.context);
    window.p8Calls.push({task:data.task,ctx});
    if(data.task==="roadmap")return {ok:true,content:JSON.stringify({
     subject:"AWS Cloud Practitioner",format:"65-question MCQ certification exam, 90 minutes (pass 700/1000)",
     lessons:[
      {chapter:"Domain 1: Security",title:"IAM & Shared Responsibility",difficulty:"Foundation",topics:["IAM Least Privilege","Shared Responsibility"],refs:["aws-guide.txt · §1"]},
      {chapter:"Domain 2: Technology",title:"Compute & Storage Services",difficulty:"Intermediate",topics:["EC2","S3 Storage"],refs:["aws-guide.txt · §2"]}
     ]
    })};
    if(data.task==="lesson"){
     if(ctx.revisionMode)return {ok:true,content:JSON.stringify({sections:[
      {title:"Understanding IAM Least Privilege",text:"Grant only the exact actions needed for a role, never wildcard admin rights.",kind:"explanation"},
      {title:"Alternative Worked Example: S3 Read-Only Role",text:"A reporting Lambda only needs s3:GetObject on one bucket instead of s3:*.",kind:"worked_example",table:[["Policy","Scope","Risk"],["s3:* on *","All buckets","Over-privileged"],["s3:GetObject on logs","Single bucket","Least privilege"]]}
     ]})};
     return {ok:true,content:JSON.stringify({sections:[
      {title:ctx.lesson?.title||"Cloud Lesson",text:"Core cloud concepts grounded in uploaded AWS material.",kind:"explanation"}
     ]})};
    }
    if(data.task==="chat")return {ok:true,content:JSON.stringify({
     answer:"In "+ctx.subject+" (Lesson "+ctx.currentLesson?.number+": "+ctx.currentLesson?.title+"), your marked result showed a deduction on IAM Least Privilege (0/2).",
     sections:[{title:"Least Privilege Rule",text:"Start from deny-all and allow only required IAM actions.",kind:"definition",definition:{term:"Least Privilege",meaning:"Granting only the minimum permissions required to perform a task."}}],
     actions:[{type:"open_revision",label:"Open Adaptive Revision"},{type:"open_lesson",label:"Continue to Lesson 2",lessonIndex:1}]
    })};
    if(data.task==="test"||data.task==="mock"){
     if(ctx.prepMode==="quick_mcq"&&window.p8BadQuickOnce){
      window.p8BadQuickOnce=false;
      return {ok:true,content:JSON.stringify({title:"Invalid Quick",questions:[{prompt:"Calculate 2+2.",type:"calculation",marks:1,correct:4}]})};
     }
     if(ctx.prepMode==="weak_topic")return {ok:true,content:JSON.stringify({
      title:"Weak-Topic Practice: IAM Least Privilege",
      questions:[{topic:"IAM Least Privilege",prompt:"Which IAM policy best follows least privilege for a read-only auditor?",type:"single",marks:2,options:["Allow s3:GetObject on audit-bucket only","Allow *:* on all resources","Share the root account password","Attach AdministratorAccess to every user"],correct:"Allow s3:GetObject on audit-bucket only",model:"Restricting actions and resources enforces least privilege."}]
     })};
     if(ctx.prepMode==="chapter_test")return {ok:true,content:JSON.stringify({
      title:"Domain 2 Chapter Test",
      questions:[{topic:"S3 Storage",prompt:"Which AWS service provides durable object storage?",type:"single",marks:1,options:["Amazon S3","Amazon EC2","AWS IAM","Amazon Route 53"],correct:"Amazon S3",model:"Amazon S3 stores objects in buckets."}]
     })};
     if(ctx.prepMode==="timed_mock")return {ok:true,content:JSON.stringify({
      title:"AWS Cloud Practitioner Certification Timed Mock",timeLimitMinutes:90,
      questions:[
       {topic:"IAM Least Privilege",prompt:"Who is responsible for configuring IAM user permissions under the Shared Responsibility Model?",type:"single",marks:1,options:["The customer","AWS physical security","The local ISP","Hardware vendors"],correct:"The customer",model:"Customers manage security IN the cloud, including IAM."},
       {topic:"S3 Storage",prompt:"Which storage class is designed for long-term archival at lowest storage cost?",type:"single",marks:1,options:["Amazon S3 Glacier Deep Archive","Amazon EBS gp3","Amazon S3 Standard","Instance Store"],correct:"Amazon S3 Glacier Deep Archive",model:"Glacier Deep Archive targets long-term archival."}
      ]
     })};
     if(ctx.prepMode==="quick_mcq")return {ok:true,content:JSON.stringify({
      title:"Quick Cloud MCQ Drill",
      questions:[{topic:"EC2",prompt:"Which pricing model offers the steepest discount for fault-tolerant workloads?",type:"single",marks:1,options:["Spot Instances","On-Demand","Dedicated Hosts","Standard Support"],correct:"Spot Instances",model:"Spot uses spare EC2 capacity at up to 90% discount."}]
     })};
     return {ok:true,content:JSON.stringify({
      title:"Lesson 1 · IAM & Shared Responsibility",
      questions:[
       {topic:"IAM Least Privilege",prompt:"Which practice enforces least privilege in IAM?",type:"single",marks:2,options:["Grant only required actions on specific resources","Assign AdministratorAccess by default","Reuse root keys across teams","Disable MFA for automation"],correct:"Grant only required actions on specific resources",model:"Least privilege scopes both actions and resources.",distractors:{"Assign AdministratorAccess by default":"Grants unrestricted access beyond what is needed."}},
       {topic:"Shared Responsibility",prompt:"Which layer is AWS directly responsible for securing?",type:"single",marks:2,options:["Physical data-centre facilities","Customer S3 bucket policies","Guest OS firewall rules","Application passwords"],correct:"Physical data-centre facilities",model:"AWS secures the underlying cloud infrastructure."}
      ]
     })};
    }
    throw Error("Unexpected Phase 8 task: "+data.task);
   };
  });
  await installP8Bridge();
  await click('[data-library="newfolder"]');
  await page.locator("#folder-name").fill("Phase 8 Cloud Practitioner");
  await click("#folder-form button");
  await page.getByRole("heading",{name:"Phase 8 Cloud Practitioner",exact:true}).first().waitFor();
  await tab("documents");
  await page.locator("#folder-upload").setInputFiles([
   {name:"aws-guide.txt",mimeType:"text/plain",buffer:Buffer.from("P8_AWS_GUIDE: Domain 1 Security (IAM Least Privilege, Shared Responsibility). Domain 2 Technology (EC2 Spot, S3 Glacier Deep Archive).")},
   {name:"aws-past-paper.txt",mimeType:"text/plain",buffer:Buffer.from("Previous examination: 65 MCQ certification exam, 90 minutes, pass 700/1000. No Python or calculus.")}
  ]);
  await page.waitForFunction(()=>state.files.length===2&&!busy);
  await tab("roadmap");
  await page.locator("#goal-examDate").fill("2026-11-20");
  await page.locator("#notes").fill("Focus on IAM and S3 certification domains");
  await click("details.preferences summary");
  await page.locator('input[data-preference="Exam practice"]').check();
  await click('[data-action="plan"]');await visible('[data-action="openlesson"]');await idle();
  // Before any assessment is marked, Revision must show honest empty state with zero invented stats.
  await tab("revision");
  await page.getByRole("heading",{name:"Revision priorities",exact:true}).waitFor();
  assert.match(await page.locator("#main").innerText(),/No evaluated marks yet/);
  await tab("mock-exams");
  assert.equal(await page.locator('[data-library="prep-go"][data-mode="weak_topic"]').isDisabled(),true,"Weak-topic revision must stay disabled until real marked deductions exist");
  // Complete Lesson 1 with one real wrong answer (IAM Least Privilege 0/2) and one right answer (Shared Responsibility 2/2).
  await tab("roadmap");
  await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
  await click('[data-action="starttest"]');await visible(".testhead");await idle();
  await page.locator('input[data-key="q1"][value="Assign AdministratorAccess by default"]').check();
  await page.locator('input[data-key="q2"][value="Physical data-centre facilities"]').check();
  await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
  await page.waitForFunction(()=>document.querySelector(".score")?.textContent.includes("2 / 4"));
  // Contextual Chat: verify subject/lesson/weakness badges, full 8-item AI context, structured rendering, and navigation action.
  await tab("chat");
  const ctxStrip=await page.locator("[data-chat-context]").innerText();
  assert.ok(ctxStrip.includes("Phase 8 Cloud Practitioner"));
  assert.ok(ctxStrip.includes("Lesson 1: IAM & Shared Responsibility"));
  assert.ok(ctxStrip.includes("1 weak topic"));
  await click('[data-library="suggest"][data-prompt="Explain my mistakes"]');
  await click('#chat-form button[type="submit"], #chat-form button.primary');
  await page.waitForFunction(()=>document.querySelectorAll(".bubble").length>=2&&!busy);
  const chatCall=await page.evaluate(()=>window.p8Calls.find(c=>c.task==="chat"));
  assert.equal(chatCall.ctx.subject,"AWS Cloud Practitioner");
  assert.equal(chatCall.ctx.currentLesson.title,"IAM & Shared Responsibility");
  assert.equal(chatCall.ctx.nextLesson.title,"Compute & Storage Services");
  assert.equal(chatCall.ctx.documents.length,2);
  assert.equal(chatCall.ctx.scope.goal.examDate,"2026-11-20");
  assert.equal(chatCall.ctx.results[0].earned,2);
  assert.equal(chatCall.ctx.weaknesses[0].topic,"IAM Least Privilege");
  assert.deepEqual(chatCall.ctx.preferences,["Exam practice"]);
  assert.ok(chatCall.ctx.sources.includes("P8_AWS_GUIDE"));
  const chatText=await page.locator(".chat-panel").innerText();
  assert.ok(chatText.includes("Least Privilege Rule"),"Chat must render structured educational sections");
  await visible('[data-library="chat-act"][data-type="open_revision"]');
  await visible('[data-library="chat-act"][data-type="open_lesson"][data-index="1"]');
  // Navigate directly to Adaptive Revision via the contextual chat action button.
  await click('[data-library="chat-act"][data-type="open_revision"]');
  await page.waitForFunction(()=>document.body.dataset.surface==="revision");
  const revInitial=await page.locator("#main").innerText();
  assert.match(revInitial,/IAM Least Privilege/);
  assert.match(revInitial,/Marked score: 0 \/ 2/);
  assert.ok(!revInitial.includes("Shared Responsibility · Marked score"),"Strong topic must not be flagged as weak");
  assert.match(revInitial,/Lesson 2 · Compute & Storage Services/,"Next lesson must remain recommended without blocking progression");
  // Generate weak-concept explanation & alternative worked example, verify persistence across reload.
  await click('[data-library="rev-explain"]');
  await page.waitForFunction(()=>document.querySelector("#main")?.textContent.includes("Alternative Worked Example: S3 Read-Only Role")&&!busy);
  await page.reload();await page.waitForFunction(()=>document.querySelector("#main")?.textContent.includes("Alternative Worked Example: S3 Read-Only Role")&&!busy);
  await installP8Bridge();
  // Generate targeted weak-topic practice inside the same subject folder, complete it, and verify Lesson 1 attempt stays intact.
  await click('[data-library="prep-go"][data-mode="weak_topic"]');await visible(".testhead");await idle();
  assert.match(await page.locator("#main").innerText(),/Weak-Topic Practice: IAM Least Privilege/);
  await page.locator('input[data-key="q1"][value="Allow s3:GetObject on audit-bucket only"]').check();
  await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
  assert.equal(await page.locator("#attempt-picker option").count(),2);
  // Examination preparation modes: verify subject format (65-question MCQ, 90 min — NOT 100-mark math/Python), quick-MCQ retry, chapter test, timed mock with non-destructive timer.
  await tab("mock-exams");
  const mockText=await page.locator("#main").innerText();
  assert.ok(mockText.includes("65-question MCQ certification exam, 90 minutes"));
  assert.ok(mockText.includes("Exam: 2026-11-20"));
  for(const mode of ["chapter_test","quick_mcq","practical","mixed_topic","difficult","weak_topic","timed_mock"])
   await visible('[data-library="prep-go"][data-mode="'+mode+'"]');
  await page.setViewportSize({width:360,height:800});
  assert.ok(await noOverflow(),"Phase 8 Mock Exams (.sel controls) overflow at 360px");
  await page.setViewportSize({width:1280,height:900});
  // Quick MCQ revision: rejects written question once and retries cleanly.
  await click('[data-library="prep-go"][data-mode="quick_mcq"]');await visible(".testhead");await idle();
  assert.match(await page.locator("#main").innerText(),/Quick Cloud MCQ Drill/);
  // Chapter test on Domain 2.
  await tab("mock-exams");
  await page.locator("#prep-chapter").selectOption("1");
  await click('[data-library="prep-go"][data-mode="chapter_test"]');await visible(".testhead");await idle();
  assert.match(await page.locator("#main").innerText(),/Domain 2 Chapter Test/);
  // Timed mock examination (90 min) matching AWS certification format + non-destructive timer controls.
  await tab("mock-exams");
  await page.locator("#prep-mins").selectOption("90");
  await click('[data-library="prep-go"][data-mode="timed_mock"]');await visible("#exam-timer");await idle();
  assert.match(await page.locator("#exam-timer-clock").innerText(),/^(?:90:00|89:5\d)$/);
  await page.locator('input[data-key="q1"][value="The customer"]').check();
  await click('[data-library="timer-toggle"]');
  assert.match(await page.locator("#exam-timer-status").innerText(),/Timer paused/);
  assert.equal(await page.locator('input[data-key="q1"][value="The customer"]').isChecked(),true,"Pausing timer must preserve answers");
  await click('[data-library="timer-reset"]');
  assert.equal(await page.locator("#exam-timer-clock").innerText(),"90:00");
  assert.equal(await page.locator('input[data-key="q1"][value="The customer"]').isChecked(),true,"Resetting timer must preserve answers");
  await page.reload();await visible("#exam-timer");await idle();
  await installP8Bridge();
  assert.equal(await page.locator('input[data-key="q1"][value="The customer"]').isChecked(),true,"Timed mock draft must survive reload");
  await page.setViewportSize({width:360,height:800});
  assert.ok(await noOverflow(),"Phase 8 timed mock timer overflows at 360px");
  await page.setViewportSize({width:1280,height:900});
  // Navigate to Lesson 2 via contextual chat action button to verify non-blocking progression.
  await tab("chat");
  await click('[data-library="chat-act"][data-type="open_lesson"][data-index="1"]');
  await page.waitForFunction(()=>document.querySelector(".hero h1")?.textContent.includes("Compute & Storage Services")&&!busy);
  await home();
  results.push({name:"Phase 8 contextual chat with lesson/subject/results awareness and actions, real-results adaptive revision without invented stats, and non-statistics exam-prep modes",status:"passed"});
  console.log("PASS Phase 8 adaptive personal tutor, contextual chat and subject-matched exam prep");
 }
 {
  // Phase 9 acceptance (Sections 26–27): online AI vs offline distinction,
  // exhausted AI credits keeping all previously generated lessons, interactive
  // demos, worked examples, saved assessments, local MCQ marking, saved answers,
  // backups, previous results, available marking memoranda and timed mock
  // accessible, plus exporting a user-created subject as a portable study pack
  // and re-importing it completely offline without any AI bridge.
  await page.evaluate(()=>{
   window.p9CreditsExhausted=false;
   window.requestFolioTutor=async({data})=>{
    if(window.p9CreditsExhausted){
     return {ok:false,code:"AI_CREDITS_EXHAUSTED",error:"Credits exhausted",gatewayCooldown:{code:"AI_CREDITS_EXHAUSTED",until:Date.now()+180000}};
    }
    const ctx=JSON.parse(data.context);
    if(data.task==="roadmap")return {ok:true,content:JSON.stringify({
     subject:"Phase 9 Digital Logic",format:"45-min MCQ & circuit analysis",
     lessons:[
      {chapter:"Unit 1",title:"Boolean Gates & Karnaugh Maps",difficulty:"Foundation",topics:["NAND universality","Truth tables"],refs:["logic-guide.txt"]},
      {chapter:"Unit 2",title:"Sequential Flip-Flops",difficulty:"Intermediate",topics:["D flip-flop","Clocking"],refs:["logic-guide.txt"]}
     ]
    })};
    if(data.task==="lesson")return {ok:true,content:JSON.stringify({sections:[
     {kind:"explanation",title:"NAND Gate Universality",text:"Any Boolean function can be constructed using only NAND gates."},
     {kind:"worked_example",title:"Worked Example: NOT from NAND",text:"Tie both inputs of a NAND gate to A: NAND(A, A) = NOT(A)."},
     {kind:"visual",title:"Interactive Propagation Delay",text:"Adjust stage count to observe total path delay.",visual:{type:"slider",title:"Gate Delay Calculator",controls:[{id:"g",label:"Gate stages",min:1,max:10,step:1,value:3},{id:"d",label:"Delay per gate",min:2,max:20,step:2,value:4,unit:"ns"}],outputs:[{label:"Total delay",expr:"g * d",unit:"ns",decimals:0}]}}
    ]})};
    if(data.task==="test"||data.task==="mock"){
     if(ctx.prepMode==="timed_mock")return {ok:true,content:JSON.stringify({
      title:"Digital Logic 45-Min Timed Mock",timeLimitMinutes:45,
      questions:[{topic:"NAND universality",prompt:"Which gate is functionally complete on its own?",type:"single",marks:2,options:["NAND","AND","OR","XOR"],correct:"NAND",model:"NAND alone can implement NOT, AND and OR."}]
     })};
     return {ok:true,content:JSON.stringify({
      title:"Lesson 1 · Boolean Gates",
      questions:[
       {topic:"NAND universality",prompt:"What is NAND(A, A) equivalent to?",type:"single",marks:2,options:["NOT A","A","0","1"],correct:"NOT A",model:"Tying NAND inputs together inverts A.",distractors:{"A":"NAND inverts the conjunction."}},
       {topic:"Truth tables",prompt:"Simplify F = A·B + A·B' showing Boolean algebra steps.",type:"calculation",marks:3,model:"F = A·(B + B') = A·1 = A."}
      ]
     })};
    }
    if(data.task==="mark")return {ok:true,content:JSON.stringify({rows:[{key:ctx.questions[0].key,earned:3,feedback:"Exact factoring.",model:"F = A·(B + B') = A."}],strengths:["Clean algebra"],weaknesses:[],priorities:["Practise K-maps"],worked:"A(B+B')=A"})};
    return {ok:false,code:"AI_REQUEST_INVALID",error:"Unexpected Phase 9 task: "+data.task};
   };
  });
  await click('[data-library="newfolder"]');await visible("#folder-name");
  await page.locator("#folder-name").fill("Phase 9 Digital Logic");
  await click("#folder-form button");
  await page.getByRole("heading",{name:"Phase 9 Digital Logic",exact:true}).first().waitFor();
  await tab("documents");
  await page.locator("#folder-upload").setInputFiles([
   {name:"logic-guide.txt",mimeType:"text/plain",buffer:Buffer.from("P9_LOGIC_GUIDE: NAND universality and Boolean algebra simplification.")},
   {name:"logic-past-paper.txt",mimeType:"text/plain",buffer:Buffer.from("Q1: NAND(A,A). Q2: Simplify A*B + A*B'.")},
   {name:"logic-memo.txt",mimeType:"text/plain",buffer:Buffer.from("P9_MEMO_RULE: Award 2 marks for factoring A and 1 mark for applying B + B' = 1.")}
  ]);
  await page.waitForFunction(()=>state.files.length===3&&!busy);
  const p9Paper=await page.evaluate(()=>state.files.find(f=>f.name==="logic-past-paper.txt").id);
  const p9Memo=await page.evaluate(()=>state.files.find(f=>f.name==="logic-memo.txt").id);
  await page.locator('select[data-file="'+p9Paper+'"]').selectOption("Previous examination");
  await page.locator('select[data-memo="'+p9Memo+'"]').selectOption(p9Paper);
  await tab("roadmap");await click('[data-action="plan"]');await visible('[data-action="openlesson"]');await idle();
  // Open Lesson 1, its assessment, and a 45-min timed mock BEFORE exhausting AI credits.
  await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
  await click('[data-action="starttest"]');await visible(".testhead");await idle();
  await tab("mock-exams");
  await page.locator("#prep-mins").selectOption("45");
  await click('[data-library="prep-go"][data-mode="timed_mock"]');await visible("#exam-timer");await idle();
  // Exhaust AI credits now — verify every previously generated feature STILL works and live AI shows clear error!
  await page.evaluate(()=>{window.p9CreditsExhausted=true;});
  // 1. Live AI vs Offline ready distinction on Roadmap: Lesson 0 is Offline ready, Lesson 1 (ungenerated) is Live AI.
  await tab("roadmap");
  const roadHtml=await page.locator("#main").innerHTML();
  assert.ok(roadHtml.includes('data-ai-mode="offline"')&&roadHtml.includes('data-ai-mode="live"'),"Roadmap must distinguish Offline ready vs Live AI");
  // Attempting ungenerated Lesson 2 fails with understandable exhausted-credit error without breaking saved content.
  await click('[data-action="openlesson"][data-i="1"]');await idle();
  await page.getByRole("alert").filter({hasText:/Project AI credits are exhausted.*Gateway cooldown/}).waitFor();
  // 2. Saved Lesson 1 + worked example + interactive slider STILL open and respond while credits are exhausted.
  await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
  assert.ok((await page.locator(".prose").innerText()).includes("Worked Example: NOT from NAND"));
  await page.locator('input[data-var="g"]').fill("5");
  await page.locator('input[data-var="g"]').dispatchEvent("input");
  assert.ok((await page.locator('[data-slider-out]').innerText()).includes("20 ns"),"Interactive slider must work without AI");
  // 3. Saved Assessment + saved answers + JSON backup + local MCQ marking STILL work while credits are exhausted.
  await click('[data-action="starttest"]');await visible(".testhead");await idle();
  await page.locator('input[data-key="q1"][value="NOT A"]').check();
  await page.locator('textarea[data-key="q2"]').fill("F = A(B + B') = A");
  const p9Backup=await download('[data-library="download-draft"]');
  assert.equal(p9Backup.answers.q1,"NOT A");
  await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
  // Local MCQ marked (2/2), written part pending with clear exhausted-credit explanation, saved answers & results intact!
  const p9Attempt=await download('[data-library="export-attempt"]');
  assert.equal(p9Attempt.result.earned,2);
  assert.equal(p9Attempt.result.markedMax,2);
  assert.equal(p9Attempt.result.max,5);
  assert.match(p9Attempt.result.priorities.join(" "),/Project AI credits are exhausted/);
  // 4. Available marking memorandum opens directly from Results into Documents reader offline.
  await visible('[data-library="open-memo"][data-id="'+p9Memo+'"]');
  await click('[data-library="open-memo"][data-id="'+p9Memo+'"]');
  await page.waitForFunction(()=>document.body.dataset.surface==="documents");
  await page.waitForFunction(()=>document.querySelector("#reader-content")?.textContent.includes("P9_MEMO_RULE"));
  // 5. Chat displays clear exhausted-credit error on live message without losing subject data.
  await tab("chat");
  await visible('[data-chat-context] [data-ai-mode="live"]');
  await page.locator("#chat-input").fill("Explain K-maps");
  await click('#chat-form button.primary');await idle();
  await page.getByRole("alert").filter({hasText:/Project AI credits are exhausted/}).waitFor();
  // 6. Export user-created subject as a portable study pack from Overview while AI credits are exhausted!
  await tab("overview");
  await visible('[data-library="export-pack"]');
  const portablePack=await download('[data-library="export-pack"]');
  assert.equal(portablePack.schema,"folio-pack-v1");
  assert.equal(portablePack.subject,"Phase 9 Digital Logic");
  assert.equal(portablePack.lessons.length,1);
  assert.equal(portablePack.mocks.length,1);
  assert.equal(portablePack.mocks[0].timeLimitMinutes,45);
  assert.equal(portablePack.memos.length,1);
  assert.ok(portablePack.memos[0].text.includes("P9_MEMO_RULE"));
  // 7. Remove AI bridge completely and re-import the exported portable study pack offline!
  await home();
  await page.evaluate(()=>{delete window.requestFolioTutor;});
  await page.locator("#import-pack").setInputFiles({name:"digital-logic-pack.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(portablePack))});
  await visible('[data-action="openlesson"]');await idle();
  await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
  assert.ok((await page.locator(".prose").innerText()).includes("Worked Example: NOT from NAND"));
  await page.locator('input[data-var="g"]').fill("6");
  await page.locator('input[data-var="g"]').dispatchEvent("input");
  assert.ok((await page.locator('[data-slider-out]').innerText()).includes("24 ns"));
  await click('[data-action="starttest"]');await visible(".testhead");await idle();
  await page.locator('input[data-key="q1"][value="NOT A"]').check();
  await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
  const importedAttempt=await download('[data-library="export-attempt"]');
  assert.equal(importedAttempt.result.earned,2);
  assert.ok((await page.locator("#main").innerText()).includes("logic-memo.txt"),"Exported marking memorandum must appear in imported pack Results offline");
  await tab("mock-exams");
  await click('[data-library="mock-paper"][data-index="0"]');await visible("#exam-timer");await idle();
  assert.match(await page.locator("#exam-timer-clock").innerText(),/^45:00$/);
  await home();
  results.push({name:"Phase 9 exhausted-credit preservation, Live AI vs Offline distinction, offline memoranda, and portable study pack export/import round-trip without AI bridge",status:"passed"});
  console.log("PASS Phase 9 online/offline boundary, exhausted credits and portable study pack round-trip");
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
