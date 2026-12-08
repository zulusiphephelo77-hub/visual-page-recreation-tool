import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const report=resolve("folio-browser-report");
await mkdir(report,{recursive:true});
const url=pathToFileURL(resolve("folio-release/Folio_SDS600_Offline.html")).href;
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1280,height:900}});
const results=[],errors=[],requests=[];
await context.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort();});
async function open(target=url){
 const page=await context.newPage();
 page.on("pageerror",e=>errors.push(e.message));
 page.on("dialog",d=>d.accept());
 await page.goto(target);
 return page;
}
const click=(page,selector)=>page.locator(selector).first().click();
const visible=(page,selector)=>page.locator(selector).first().waitFor({state:"visible"});
const idle=page=>page.waitForFunction(()=>!busy);
const download=async(page,selector)=>{
 const [file]=await Promise.all([page.waitForEvent("download"),click(page,selector)]);
 return JSON.parse(await readFile(await file.path(),"utf8"));
};
const step=async(name,fn)=>{
 try{await fn();results.push({name,status:"passed"});console.log("PASS "+name);}
 catch(e){results.push({name,status:"failed",error:String(e)});throw e;}
};
async function createFolder(page,name){
 await click(page,'[data-library="newfolder"]');
 await visible(page,"#folder-name");
 await page.locator("#folder-name").fill(name);
 await click(page,"#folder-form button");
}
const questions=[
 {id:"choice",type:"single",prompt:"Which value is correct?",options:["A","B","C","D"],correct:"A",marks:2,model:"A is correct."},
 {id:"code",type:"programming",prompt:"Write a short program.",marks:3}
];
const fixture={schema:"folio-pack-v1",subject:"Concurrent storage fixture",format:"Training",training:true,
 lessons:[{id:"lesson",title:"Concurrent writes",topics:["Storage"],refs:[],sections:[{title:"Storage",text:"Preserve earlier work."}],questions}],
 mocks:[{id:"mock",title:"Mock paper",questions}]};
const feedback=(attempt,mark,label)=>({schema:"folio-feedback-v1",attemptId:attempt.id,
 rows:attempt.result.rows.map(row=>({key:row.key,earned:row.earned??mark,feedback:label,model:"Review"})),
 strengths:[],weaknesses:[],priorities:[],worked:""});
const uploadFeedback=(page,data)=>page.locator("#import-feedback").setInputFiles({name:"feedback.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
const catalogRaw=page=>page.evaluate(()=>localStorage.getItem("folio.library.v2"));
// A real browser event tests listener registration/cancellation without
// automating or assuming the browser's native confirmation UI.
const exitBlocked=page=>page.evaluate(()=>{
 const event=new Event("beforeunload",{cancelable:true});
 window.dispatchEvent(event);
 return event.defaultPrevented;
});
let a,b,assessmentUrl,scope,key,attempt;
const firstAnswer="  first tab answer\n    exact indentation\n",secondAnswer="  second tab answer\n    keep my draft\n";
try{
 a=await open();await visible(a,'[data-library="newfolder"]');
 b=await open();await visible(b,'[data-library="newfolder"]');
 await step("Two offline tabs share a library; stale catalog writes fail closed and export",async()=>{
  assert.equal(await exitBlocked(a),false);
  assert.equal(await exitBlocked(b),false);
  await createFolder(a,"First tab subject");
  await a.waitForFunction(()=>document.body.dataset.surface==="overview");
  const saved=await catalogRaw(a);
  assert.equal(await catalogRaw(b),saved,"The second page must see the same durable storage");
  await createFolder(b,"Second tab subject");
  await visible(b,'[data-library="export-catalog-conflict"]');
  assert.equal(await b.locator("#drawer").evaluate(el=>el.open),false,
    "The folder modal must release the recovery controls after a conflict");
  assert.equal(await catalogRaw(a),saved);
  assert.match(await b.locator("#saved").innerText(),/conflict/i);
  assert.equal(await exitBlocked(b),true);
  assert.equal(await exitBlocked(a),false);
  const rejected=await download(b,'[data-library="export-catalog-conflict"]');
  assert.ok(rejected.folders.some(f=>f.name==="Second tab subject"));
  await b.screenshot({path:resolve(report,"concurrent-catalog-conflict.png"),fullPage:true});
  await click(b,'[data-library="recover-catalog-conflict"]');
  await visible(b,'[data-library="newfolder"]');
  assert.equal(await b.evaluate(()=>catalogWriteConflict),null);
  assert.equal(await exitBlocked(b),false);
  assert.equal(await catalogRaw(b),saved);
  await createFolder(b,"Second tab subject");
  await b.waitForFunction(()=>document.body.dataset.surface==="overview");
  const both=JSON.parse(await catalogRaw(a));
  assert.deepEqual(both.folders.map(f=>f.name).sort(),["First tab subject","Second tab subject"]);
  await b.close();b=null;
 });
 await step("Interrupted uploads recover exact files in their original subject after navigation",async()=>{
  // Tab a still owns the older catalog. Reopen it before testing uploads.
  await a.close();a=await open();await visible(a,'[data-library="newfolder"]');
  const destination=await a.evaluate(()=>catalog.folders.find(f=>f.name==="First tab subject").id);
  const other=await a.evaluate(()=>catalog.folders.find(f=>f.name==="Second tab subject").id);
  await click(a,'.subject-card[data-id="'+destination+'"]');
  await click(a,'.room-tabs [data-id="documents"]');
  await visible(a,"#folder-upload");
  const first="First upload · α\n\nKeep exact indentation:\n    x = 1\n";
  const second="Second upload · β\n  exact bytes\n";
  await a.evaluate(()=>{
    const original=Materials.add;
    Materials.add=async function(record){
      const result=await original.call(this,record);
      if(record.blob?.name==="paused-first.txt"){
        Materials.add=original;
        location.hash="";
      }
      return result;
    };
  });
  await a.locator("#folder-upload").setInputFiles([
    {name:"paused-first.txt",mimeType:"text/plain",buffer:Buffer.from(first)},
    {name:"paused-second.txt",mimeType:"text/plain",buffer:Buffer.from(second)}
  ]);
  await a.waitForFunction(()=>!busy && document.body.dataset.surface==="library" && pendingUpload?.queue.length===2);
  await visible(a,'[data-library="retry-uploads"]');
  assert.equal(await exitBlocked(a),true);
  assert.match(await a.locator("#saved").innerText(),/documents not fully saved/i);
  const queued=await a.evaluate(()=>pendingUpload.queue.map(item=>({id:item.meta.id,name:item.meta.name,folder:item.meta.folder,stored:item.stored})));
  assert.deepEqual(queued.map(item=>item.stored),[true,false]);
  assert.ok(queued.every(item=>item.folder===destination));
  assert.equal(await a.evaluate(ids=>catalog.files.some(f=>ids.includes(f.id)),queued.map(item=>item.id)),false);
  assert.equal(await a.evaluate(async id=>(await Materials.get(id)).blob.text(),queued[0].id),first);
  assert.equal(await a.evaluate(async id=>(await Materials.get(id))==null,queued[1].id),true);
  for(const [i,expected] of [first,second].entries()){
    const [file]=await Promise.all([
      a.waitForEvent("download"),
      click(a,'[data-library="download-queued-upload"][data-id="'+queued[i].id+'"]')
    ]);
    assert.equal(file.suggestedFilename(),queued[i].name);
    assert.deepEqual(await readFile(await file.path()),Buffer.from(expected));
  }
  await a.screenshot({path:resolve(report,"interrupted-upload-recovery.png"),fullPage:true});
  // Explicitly retry from another subject; destination must remain unchanged.
  await click(a,'.subject-card[data-id="'+other+'"]');
  await a.waitForFunction(id=>room?.id===id,other);
  await visible(a,'[data-library="retry-uploads"]');
  await click(a,'[data-library="retry-uploads"]');
  await a.waitForFunction(()=>!busy && pendingUpload===null);
  assert.equal(await exitBlocked(a),false);
  assert.equal(await a.evaluate(()=>room.id),other);
  const saved=JSON.parse(await catalogRaw(a));
  for(const item of queued){
    const matches=saved.files.filter(f=>f.id===item.id);
    assert.equal(matches.length,1);
    assert.equal(matches[0].folder,destination);
  }
  assert.equal(await a.evaluate(()=>state.files.some(f=>f.name.startsWith("paused-"))),false);
  b=await open();await visible(b,'[data-library="newfolder"]');
  for(const [i,expected] of [first,second].entries()){
    assert.equal(await b.evaluate(async id=>(await Materials.get(id)).blob.text(),queued[i].id),expected);
    assert.equal(await b.evaluate(id=>catalog.files.filter(f=>f.id===id).length,queued[i].id),1);
  }
  await b.close();b=null;
 });
 await step("Interrupted study pack import recovers original bytes, identity and assessment draft",async()=>{
  await a.close();a=await open();await visible(a,'[data-library="newfolder"]');
  const recoveredFixture={...fixture,subject:"Interrupted pack fixture · α"};
  const originalBytes=Buffer.from(JSON.stringify(recoveredFixture,null,2)+"\n");
  const existingCatalog=JSON.parse(await catalogRaw(a));
  const destination=existingCatalog.folders.find(f=>f.name==="First tab subject").id;
  await a.evaluate(id=>{
    const original=Materials.add;
    window.interruptedPackInserts=0;
    Materials.add=async function(record){
      const result=await original.call(this,record);
      if(record.id.startsWith("pack/")){
        window.interruptedPackInserts++;
        location.hash=new URLSearchParams({kind:"folder",id,tab:"overview"}).toString();
      }
      return result;
    };
  },destination);
  await a.locator("#import-pack").setInputFiles({name:"interrupted-pack.json",mimeType:"application/json",buffer:originalBytes});
  await a.waitForFunction(id=>!busy && room?.id===id && pendingPackImport?.stored,destination);
  await visible(a,'[data-library="retry-pack-import"]');
  const id=await a.evaluate(()=>pendingPackImport.id);
  assert.equal(await exitBlocked(a),true);
  assert.match(await a.locator("#saved").innerText(),/study pack not fully saved/i);
  assert.deepEqual(JSON.parse(await catalogRaw(a)),existingCatalog);
  assert.deepEqual(await a.evaluate(id=>Materials.get("pack/"+id),id),{id:"pack/"+id,pack:recoveredFixture});
  const [file]=await Promise.all([a.waitForEvent("download"),click(a,'[data-library="download-pack-import"]')]);
  assert.equal(file.suggestedFilename(),"interrupted-pack.json");
  assert.deepEqual(await readFile(await file.path()),originalBytes);
  await a.screenshot({path:resolve(report,"interrupted-pack-recovery.png"),fullPage:true});
  await click(a,'[data-library="retry-pack-import"]');
  await visible(a,'[data-action="openlesson"]');
  await a.waitForFunction(id=>!busy && pendingPackImport===null && room?.id===id && historyStatus==="ready",id);
  assert.equal(await a.evaluate(()=>window.interruptedPackInserts),1);
  assert.equal(await exitBlocked(a),false);
  const registered=JSON.parse(await catalogRaw(a));
  assert.deepEqual(registered,{...existingCatalog,packs:[...existingCatalog.packs,{id,name:recoveredFixture.subject}]});
  await click(a,'[data-action="openlesson"][data-i="0"]');
  await click(a,'[data-action="starttest"]');
  await visible(a,'textarea[data-key]');
  await idle(a);
  const testId="pack-"+id+"/lesson-0";
  assert.equal(await a.evaluate(()=>currentTest().id),testId);
  assert.deepEqual(await a.evaluate(()=>currentTest().questions),recoveredFixture.lessons[0].questions);
  const exactDraft="  restored pack answer\n    keep indentation\n";
  await a.locator('textarea[data-key]').first().fill(exactDraft);
  b=await open(a.url());await visible(b,'textarea[data-key]');
  await b.waitForFunction(()=>historyStatus==="ready");
  assert.equal(await b.evaluate(()=>currentTest().id),testId);
  assert.equal(await b.locator('textarea[data-key]').first().inputValue(),exactDraft);
  assert.deepEqual(await b.evaluate(id=>Materials.get("pack/"+id),id),{id:"pack/"+id,pack:recoveredFixture});
  assert.equal(await b.evaluate(id=>catalog.packs.filter(p=>p.id===id).length,id),1);
  await b.close();b=null;
 });
 await step("Create a real offline assessment and open it in a second tab",async()=>{
  // Reload first to observe the newer catalog rather than attempting a stale import.
  await a.close();a=await open();await visible(a,'[data-library="newfolder"]');
  await a.locator("#import-pack").setInputFiles({name:"concurrency-pack.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(fixture))});
  await visible(a,'[data-action="openlesson"]');
  await click(a,'[data-action="openlesson"][data-i="0"]');
  await click(a,'[data-action="starttest"]');
  await visible(a,'textarea[data-key]');
  await idle(a);
  assessmentUrl=a.url();
  ({scope,key}=await a.evaluate(()=>({scope:sessionKey,key:draftPrefix(currentTest())+document.querySelector("textarea[data-key]").dataset.key})));
  b=await open(assessmentUrl);
  await visible(b,'textarea[data-key]');
  await b.waitForFunction(()=>historyStatus==="ready");
  assert.equal(await b.evaluate(()=>sessionKey),scope);
 });
 await step("Stale draft and workspace edits retain exact unsaved data without replacing the first tab",async()=>{
  await a.locator('textarea[data-key]').first().fill(firstAnswer);
  assert.equal(await b.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),firstAnswer);
  await b.locator('textarea[data-key]').first().fill(secondAnswer);
  assert.equal(await a.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),firstAnswer);
  assert.equal(await b.locator('textarea[data-key]').first().inputValue(),secondAnswer);
  assert.match(await b.locator("#saved").innerText(),/save failed/i);
  assert.equal(await exitBlocked(b),true);
  assert.equal(await exitBlocked(a),false);
  const draft=await download(b,'[data-library="download-draft"]');
  assert.equal(draft.answers.code,secondAnswer);
  await visible(b,'[data-library="export-unsaved-workspaces"]');
  const draftOnly=await download(b,'[data-library="export-unsaved-workspaces"]');
  assert.equal(draftOnly.unsavedAnswers[key],secondAnswer);
  await a.evaluate(()=>{state.notes="First tab workspace metadata";save();});
  const firstWorkspace=await a.evaluate(k=>localStorage.getItem(k),scope);
  await b.evaluate(()=>{state.notes="  Second tab unsaved metadata";save();render();});
  assert.equal(await b.evaluate(k=>localStorage.getItem(k),scope),firstWorkspace);
  await visible(b,'[data-library="export-unsaved-workspaces"]');
  const backup=await download(b,'[data-library="export-unsaved-workspaces"]');
  assert.equal(backup.workspaces[scope].notes,"  Second tab unsaved metadata");
  assert.equal(backup.unsavedAnswers[key],secondAnswer);
  await click(b,'[data-library="retry-workspace-write"]');
  assert.equal(await b.evaluate(k=>localStorage.getItem(k),scope),firstWorkspace);
  assert.match(await b.locator("#saved").innerText(),/conflict/i);
  await b.screenshot({path:resolve(report,"concurrent-workspace-conflict.png"),fullPage:true});
  await click(b,'[data-library="reload-workspace-conflict"]');
  await visible(b,'textarea[data-key]');
  await b.waitForFunction(()=>historyStatus==="ready");
  assert.equal(await b.evaluate(()=>state.notes),"First tab workspace metadata");
  assert.equal(await b.evaluate(()=>failedWorkspaceWrites.has(sessionKey)),false);
  assert.equal(await exitBlocked(b),true,"Resolving metadata must not release an unsaved answer");
  assert.equal(await b.locator('textarea[data-key]').first().inputValue(),secondAnswer);
  assert.equal(await b.evaluate(k=>failedDraftWrites.get(k),key),secondAnswer);
  assert.equal(await b.evaluate(k=>localStorage.getItem(k),scope),firstWorkspace);
  await click(b,'[data-library="reload-draft-conflict"]');
  assert.equal(await b.locator('textarea[data-key]').first().inputValue(),firstAnswer);
  assert.equal(await b.evaluate(k=>failedDraftWrites.has(k),key),false);
  assert.equal(await b.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),firstAnswer);
  assert.match(await b.locator("#saved").innerText(),/saved on this device/i);
  assert.equal(await exitBlocked(b),false);
  await b.close();b=null;
  await a.reload();await visible(a,'textarea[data-key]');
  assert.equal(await a.locator('textarea[data-key]').first().inputValue(),firstAnswer);
  assert.equal(await a.evaluate(()=>state.notes),"First tab workspace metadata");
 });
 await step("Frozen submission and partial grade are shared between tabs",async()=>{
  await a.locator('input[type=radio][data-key="choice"]').first().check();
  // Fail one native insert call before commit. The UI must expose the exact
  // frozen candidate and keep it across a new submit click.
  await a.evaluate(()=>{
    const original=Materials.add;
    Materials.add=async function(record){
      if(record.id.startsWith("attempt/")){
        Materials.add=original;
        throw Error("Injected submission insert failure");
      }
      return original.call(this,record);
    };
  });
  await click(a,'[data-action="submit"]');
  await visible(a,'[data-library="export-unsaved-submissions"]');
  await idle(a);
  assert.equal(await exitBlocked(a),true);
  const unsaved=await download(a,'[data-library="export-unsaved-submissions"]');
  assert.equal(unsaved.length,1);
  assert.equal(unsaved[0].answers.code,firstAnswer);
  await a.locator('textarea[data-key]').first().fill("Edited after failed submission");
  // Keep the downloaded JSON, destroy the page-owned candidate, and restore
  // from the real file input in a fresh visit to the same assessment.
  await a.reload();await visible(a,'textarea[data-key]');
  await a.waitForFunction(()=>historyStatus==="ready");
  assert.equal(await a.evaluate(()=>failedSubmissionWrites.size),0);
  assert.equal(await a.locator('textarea[data-key]').first().inputValue(),"Edited after failed submission");
  const restore=async data=>a.locator("#restore-frozen-submission").setInputFiles({name:"unsaved-submissions.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await restore([{...unsaved[0],answers:{...unsaved[0].answers,code:null}}]);
  await a.getByRole("alert").filter({hasText:"Invalid answer"}).waitFor();
  assert.equal(await a.evaluate(()=>failedSubmissionWrites.size),0);
  await restore(unsaved);
  await visible(a,'[data-library="retry-frozen-submission"]');
  assert.equal(await a.evaluate(()=>currentFailedSubmission().id),unsaved[0].id);
  assert.equal(await a.locator('textarea[data-key]').first().inputValue(),"Edited after failed submission");
  assert.equal(await exitBlocked(a),true);
  await click(a,'[data-library="retry-frozen-submission"]');
  await visible(a,"#attempt-picker");await idle(a);
  assert.equal(await a.evaluate(()=>failedSubmissionWrites.size),0);
  assert.equal(await a.evaluate(()=>chosenAttempt().id),unsaved[0].id);
  attempt=await download(a,'[data-library="export-attempt"]');
  assert.equal(attempt.answers.code,firstAnswer);
  assert.equal(attempt.result.rows.find(r=>r.key==="code").earned,null);
  b=await open(a.url());
  await visible(b,"#attempt-picker");
  await b.waitForFunction(()=>historyStatus==="ready");
  const same=await download(b,'[data-library="export-attempt"]');
  assert.equal(same.id,attempt.id);
  assert.deepEqual(same.answers,attempt.answers);
  assert.deepEqual(same.result,attempt.result);
 });
 await step("A stale feedback import cannot replace a newer grade in real IndexedDB",async()=>{
  await uploadFeedback(a,feedback(attempt,3,"First tab awarded feedback"));
  await a.waitForFunction(()=>chosenAttempt()?.result?.rows.some(r=>r.feedback==="First tab awarded feedback"));
  const committed=await download(a,'[data-library="export-attempt"]');
  assert.equal(committed.result.earned,5);
  const stored=await a.evaluate(id=>Materials.get("grade/"+id),attempt.id);
  await uploadFeedback(b,feedback(attempt,1,"Stale second tab feedback"));
  await b.getByRole("alert").filter({hasText:"Feedback changed in another tab"}).waitFor();
  assert.deepEqual(await b.evaluate(id=>Materials.get("grade/"+id),attempt.id),stored);
  assert.deepEqual(await b.evaluate(id=>Materials.get(id),attempt.id),await a.evaluate(id=>Materials.get(id),attempt.id));
  assert.equal((await b.evaluate(id=>Materials.get(id),attempt.id)).answers.code,firstAnswer);
  await b.screenshot({path:resolve(report,"concurrent-grade-conflict.png"),fullPage:true});
  await b.reload();await visible(b,"#attempt-picker");await b.waitForFunction(()=>historyStatus==="ready");
  const restored=await download(b,'[data-library="export-attempt"]');
  assert.equal(restored.id,attempt.id);
  assert.deepEqual(restored.answers,attempt.answers);
  assert.deepEqual(restored.result,committed.result);
 });
 await step("Concurrent frozen insert transactions admit only one new same-version attempt",async()=>{
  // Separate fixture namespace: exercise the real guarded IDB write without
  // changing any earlier learner history or draft in the browser scenario.
  const scope="folio-browser-atomic-insert";
  const template={schema:"folio-attempt-v1",scope,k:"lesson-0",time:Date.now(),
    test:{id:"atomic-test",title:"Atomic fixture",questions:[{id:"q",type:"programming",prompt:"Code",marks:2}]}};
  const left={...template,id:"attempt/"+scope+"/a",answers:{q:"  left answer\n"}};
  const right={...template,id:"attempt/"+scope+"/b",answers:{q:"  right answer\n"}};
  const insert=(page,snapshot)=>page.evaluate(async snapshot=>{
    try{await persistFrozenAttempt(snapshot,[]);return {ok:true,id:snapshot.id};}
    catch(error){return {ok:false,code:error.code};}
  },snapshot);
  const results=await Promise.all([insert(a,left),insert(b,right)]);
  assert.equal(results.filter(result=>result.ok).length,1);
  assert.equal(results.find(result=>!result.ok).code,"SUBMISSION_HISTORY_CONFLICT");
  const winner=results[0].ok?left:right,loser=results[0].ok?right:left;
  assert.deepEqual(await a.evaluate(scope=>Materials.attemptKeys(scope),scope),[winner.id]);
  assert.deepEqual(await b.evaluate(id=>Materials.get(id),winner.id),winner);
  // A deliberate retake with the now-observed history is admissible.
  await b.evaluate(({snapshot,prior})=>persistFrozenAttempt(snapshot,[prior]),{snapshot:loser,prior:winner.id});
  assert.deepEqual((await a.evaluate(scope=>Materials.attemptKeys(scope),scope)).sort(),[left.id,right.id].sort());
  assert.deepEqual(await a.evaluate(id=>Materials.get(id),winner.id),winner);
 });
 await step("No network requests or uncaught errors",async()=>{assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});
}catch(e){
 for(const [name,page] of [["first",a],["second",b]])if(page&&!page.isClosed())
  await page.screenshot({path:resolve(report,"concurrency-failure-"+name+".png"),fullPage:true}).catch(()=>{});
 throw e;
}finally{
 await writeFile(resolve(report,"concurrency-results.json"),JSON.stringify({results,errors,requests},null,2));
 await browser.close();
}
