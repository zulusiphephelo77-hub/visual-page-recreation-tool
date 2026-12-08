import {chromium} from "playwright";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
const report=resolve("folio-browser-report"),root=resolve("public/exam-tutor");
await mkdir(report,{recursive:true});
const server=createServer(async(req,res)=>{
 try{
  const name=new URL(req.url,"http://localhost").pathname.slice(1)||"index.html";
  if(!/^[a-zA-Z0-9_.-]+$/.test(name))throw Error("Invalid asset");
  const body=await readFile(resolve(root,name));
  res.writeHead(200,{"Content-Type":({".html":"text/html",".js":"text/javascript",".css":"text/css"})[extname(name)]||"application/octet-stream","Cache-Control":"no-store"});
  res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port+"/";
const profiles=["impatient","skeptical","mobile","non-native","breaker"],runs=[];
let browser;
try{
 browser=await chromium.launch({headless:true});
 for(const round of [1,2])for(const profile of profiles){
  const context=await browser.newContext({viewport:profile==="mobile"?{width:360,height:800}:{width:1280,height:900},acceptDownloads:true});
  const evidence={round,profile,status:"running",checkpoints:[],screenshots:[],errors:[],externalRequests:[]};
  runs.push(evidence);
  try{
   await context.route("**/*",route=>{
    if(route.request().url().startsWith(url))return route.continue();
    evidence.externalRequests.push(route.request().url());return route.abort();
   });
   const page=await context.newPage();
   page.on("pageerror",e=>evidence.errors.push(e.message));page.on("dialog",d=>d.accept());
   const click=sel=>page.locator(sel).first().click();
   const visible=sel=>page.locator(sel).first().waitFor({state:"visible"});
   const idle=()=>page.waitForFunction(()=>!busy);
   const shot=async label=>{
    const file="persona-"+round+"-"+profile+"-"+label+".png";
    await page.screenshot({path:resolve(report,file),fullPage:true});evidence.screenshots.push(file);
   };
   const checkpoint=async label=>{await shot(label);evidence.checkpoints.push(label);};
   const tab=async name=>{
    await click('.room-tabs [data-id="'+name+'"]');
    await page.waitForFunction(name=>document.body.dataset.surface===name,name);
   };
   const download=async sel=>{
    const [file]=await Promise.all([page.waitForEvent("download"),click(sel)]);
    return JSON.parse(await readFile(await file.path(),"utf8"));
   };
   const mobile=profile==="mobile",breaker=profile==="breaker",skeptical=profile==="skeptical",unicode=profile==="non-native";
   if(mobile){
    const cdp=await context.newCDPSession(page);
    await cdp.send("Network.enable");await cdp.send("Network.setCacheDisabled",{cacheDisabled:true});
    await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:400,downloadThroughput:50000,uploadThroughput:50000});
    await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
    evidence.throttle={latencyMs:400,bytesPerSecond:50000,cpu:4};
   }
   const subject=unicode?"Isifundo · Étude": "First lesson "+profile;
   const marker="PERSONA_SOURCE_"+profile;
   const source=marker+"\n"+(unicode?"Amanzi · water · eau. Water is H₂O.":"Water is H₂O.");
   const answer=unicode?"Amanzi · H₂O":"H₂O";
   const code=breaker?"# "+"x".repeat(5000)+"\n    exact indentation\n":"";
   const questions=[{type:"single",prompt:"Which option names water?",options:[answer,"Salt","Iron","Oxygen"],correct:answer,marks:2,model:"Water is H₂O."},
    ...(breaker?[{type:"programming",prompt:"Write a practice comment.",marks:3,model:"# Water",rubric:"Practice comment"}]:[])];
   await page.addInitScript(({subject,marker,source,questions,code})=>{
    window.personaCalls=[];
    window.requestFolioTutor=async ({data})=>{
     const ctx=JSON.parse(data.context);
     window.personaCalls.push(data.task);
     if(typeof ctx.sources!=="string"||!ctx.sources.includes(marker))return {ok:false,code:"AI_RESPONSE_INVALID"};
     let payload;
     if(data.task==="roadmap")payload={subject,format:"Practice",lessons:[{title:"Water",chapter:"Foundations",difficulty:"Easy",topics:["Water"],refs:["notes.txt"]}]};
     else if(data.task==="lesson")payload={sections:[{title:"Read",text:source},{title:"Example",text:"Water is H₂O."}]};
     else if(data.task==="test")payload={title:"Water assessment",questions};
     else if(data.task==="mark"&&code&&ctx.questions.length===1&&ctx.answers[ctx.questions[0].key]===code)
      payload={rows:[{key:ctx.questions[0].key,earned:3,feedback:"Practice comment reviewed.",model:"# Water"}],strengths:[],weaknesses:[],priorities:[],worked:""};
     else return {ok:false,code:"AI_REQUEST_INVALID"};
     return {ok:true,content:JSON.stringify(payload)};
    };
   },{subject,marker,source,questions,code});
   await page.goto(url);await visible('[data-library="newfolder"]');
   assert.equal(await page.locator(".subject-card").count(),0);
   await checkpoint("fresh-library");
   if(breaker){
    const raw='{"schema":"not-a-study-pack","text":"renamed document"}';
    await page.locator("#import-pack").setInputFiles({name:"renamed.json",mimeType:"application/json",buffer:Buffer.from(raw)});
    await visible('[data-library="discard-pack-import"]');await idle();
    assert.equal(await page.evaluate(()=>catalog.packs.length),0);
    assert.match(await page.locator("#saved").innerText(),/Study pack not fully saved/);
    await checkpoint("invalid-pack");
    const [file]=await Promise.all([page.waitForEvent("download"),click('[data-library="download-pack-import"]')]);
    assert.equal(await readFile(await file.path(),"utf8"),raw);
    await click('[data-library="discard-pack-import"]');
    await page.waitForFunction(()=>pendingPackImport===null);
   }
   await click('[data-library="newfolder"]');await visible("#folder-name");
   await page.locator("#folder-name").fill(subject);await click("#folder-form button");
   await tab("documents");
   await page.locator("#folder-upload").setInputFiles({name:"notes.txt",mimeType:"text/plain",buffer:Buffer.from(source)});
   await page.waitForFunction(()=>state.files.some(f=>f.name==="notes.txt")&&!busy);
   await visible(".reader-name");await checkpoint("document");
   if(profile==="impatient"){
    await page.evaluate(()=>{const hash=location.hash,p=new URLSearchParams(hash.slice(1));for(const tab of ["chat","overview","documents","roadmap"]){p.set("tab",tab);location.hash=p.toString();}location.hash=hash;});
    await page.waitForFunction(()=>document.body.dataset.surface==="documents");
    await visible(".reader-name");await checkpoint("rapid-navigation");
   }
   await tab("roadmap");await click('[data-action="plan"]');await visible('[data-action="openlesson"]');await idle();
   await click('[data-action="openlesson"][data-i="0"]');await visible('[data-action="starttest"]');await idle();
   assert.ok((await page.locator(".prose").innerText()).includes("Water is H₂O."));
   if(unicode)assert.ok((await page.locator(".prose").innerText()).includes("Amanzi · water · eau"));
   if(mobile)assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   await checkpoint("lesson");
   await click('[data-action="starttest"]');await visible(".testhead");await idle();
   if(skeptical){
    await page.evaluate(()=>{
     const old=Storage.prototype.setItem,key=draftPrefix(currentTest())+document.querySelector("input[data-key]").dataset.key;
     window.personaOriginalSet=old;
     Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException("Injected quota","QuotaExceededError");return old.call(this,k,v);};
    });
   }
   const option=page.locator(".option").filter({hasText:answer}).first().locator("input");
   await option.check();
   if(skeptical){
    assert.match(await page.locator("#saved").innerText(),/Save failed/);
    assert.ok(Object.values((await download('[data-library="download-draft"]')).answers).includes(answer));
    await checkpoint("quota-warning");
    await page.evaluate(()=>{Storage.prototype.setItem=window.personaOriginalSet;});
    await page.locator(".option").filter({hasText:"Salt"}).first().locator("input").check();
    await option.check();await page.waitForFunction(()=>/saved on this device/i.test(document.querySelector("#saved").textContent));
   }
   if(breaker){
    await page.locator("textarea[data-key]").fill(code);
    const backup=await download('[data-library="download-draft"]');
    assert.ok(Object.values(backup.answers).includes(code));
    await checkpoint("long-answer");
   }
   const backup=await download('[data-library="download-draft"]');
   await checkpoint("assessment");
   let interruptedId=null;
   if(breaker){
    // Interrupt the actual native insert after commit, before publication.
    await page.evaluate(()=>{
     const original=Materials.add;
     Materials.add=async function(record,guard){
      const result=await original.call(this,record,guard);
      if(record.id.startsWith("attempt/")){
       const params=new URLSearchParams(location.hash.slice(1));params.set("tab","overview");location.hash=params.toString();
      }
      return result;
     };
    });
    await click('[data-action="submit"]');
    await page.waitForFunction(()=>!busy&&!savingAttempt&&document.body.dataset.surface==="overview");
    await tab("results");await visible("#attempt-picker");await page.waitForFunction(()=>historyStatus==="ready");
    const pending=await download('[data-library="export-attempt"]');
    assert.deepEqual(pending.answers,backup.answers);
    // validateRecoveredGrade returns undefined for an absent grade; the
    // JSON export therefore omits result rather than serializing null.
    assert.equal(Object.hasOwn(pending,"result"),false);
    interruptedId=pending.id;
    assert.deepEqual(await page.evaluate(scope=>Materials.attemptKeys(scope),pending.scope),[interruptedId]);
    assert.equal(await page.evaluate(async id=>(await Materials.get("grade/"+id))===undefined,interruptedId),true);
    assert.equal(await page.evaluate(()=>window.personaCalls.filter(task=>task==="mark").length),0);
    assert.match(await page.locator("#main").innerText(),/Submission saved · marking pending/);
    await checkpoint("interrupted-submission");
    await click('[data-library="retry-mark"]');await idle();await visible("#attempt-picker");
   }else{
    await click('[data-action="submit"]');await visible("#attempt-picker");await idle();
   }
   const attempt=await download('[data-library="export-attempt"]');
   assert.deepEqual(attempt.answers,backup.answers);
   if(breaker){
    assert.equal(attempt.id,interruptedId);
    assert.equal(await page.evaluate(()=>window.personaCalls.filter(task=>task==="mark").length),1);
   }
   assert.equal(attempt.result.earned,breaker?5:2);
   assert.equal(attempt.result.markedMax,attempt.result.max);
   assert.equal(await page.locator("#attempt-picker option").count(),1);
   if(mobile)assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   await checkpoint("completed");
   await page.reload();await visible("#attempt-picker");await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
   assert.deepEqual(await download('[data-library="export-attempt"]'),attempt);
   await checkpoint("reload");
   if(breaker){
    const second=await context.newPage();second.on("pageerror",e=>evidence.errors.push(e.message));
    try{
     await second.goto(page.url());await second.locator("#attempt-picker").waitFor();await second.waitForFunction(()=>historyStatus==="ready");
     assert.equal(await second.locator("#attempt-picker").inputValue(),attempt.id);
     const [file]=await Promise.all([second.waitForEvent("download"),second.locator('[data-library="export-attempt"]').click()]);
     assert.deepEqual(JSON.parse(await readFile(await file.path(),"utf8")),attempt);
     const name="persona-"+round+"-"+profile+"-second-tab.png";
     await second.screenshot({path:resolve(report,name),fullPage:true});evidence.screenshots.push(name);
     evidence.checkpoints.push("second-tab");
    }finally{await second.close();}
   }
   assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.externalRequests,[]);
   evidence.result={earned:attempt.result.earned,max:attempt.result.max,markedMax:attempt.result.markedMax,exactReload:true,attemptCount:1};
   evidence.status="passed";
   console.log("PERSONA EVIDENCE "+JSON.stringify({round,profile,status:evidence.status,checkpoints:evidence.checkpoints,result:evidence.result}));
  }catch(error){evidence.status="failed";evidence.failure=String(error);throw error;}
  finally{await context.close();}
 }
}finally{
 await writeFile(resolve(report,"persona-runs.json"),JSON.stringify({kind:"automated synthetic learners; fresh contexts on same revision",runs},null,2));
 if(browser)await browser.close();
 await new Promise(r=>server.close(r));
}
