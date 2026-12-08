import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname } from "node:path";

const report=resolve("folio-browser-report");
await mkdir(report,{recursive:true});
const root=resolve("public/exam-tutor");
const server=createServer(async(req,res)=>{
 try{
  const name=new URL(req.url,"http://localhost").pathname.slice(1)||"index.html";
  if(!/^[a-zA-Z0-9_.-]+$/.test(name)){res.writeHead(404);res.end();return;}
  const body=await readFile(resolve(root,name));
  res.writeHead(200,{"Content-Type":({".html":"text/html",".js":"text/javascript",".css":"text/css"})[extname(name)]||"application/octet-stream","Cache-Control":"no-store"});
  res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port+"/";
const results=[];
let browser;
try{
 browser=await chromium.launch({headless:true});
 for(const width of [360,1280]){
  const context=await browser.newContext({viewport:{width,height:900}});
  try{
   const page=await context.newPage();
   const errors=[];
   page.on("pageerror",error=>errors.push(error.message));
   const rects=()=>page.evaluate(()=>{
    const rect=selector=>{
     const el=document.querySelector(selector);
     if(!el)return null;
     const r=el.getBoundingClientRect();
     return {x:r.x,y:r.y,width:r.width,height:r.height};
    };
    return {header:rect(".folio-header"),brand:rect(".folio-header .brand"),
      status:rect(".save-state"),main:rect("#main"),heading:rect("#main .hero h1"),
      action:rect('[data-action="starttest"]'),
      overflow:document.documentElement.scrollWidth>innerWidth+2,
      saved:document.querySelector("#saved").textContent};
   });
   const stable=(before,after,keys,label)=>{
    for(const key of keys)for(const coordinate of ["x","y","width","height"]){
     assert.ok(before[key]&&after[key],label+" missing "+key);
     assert.ok(Math.abs(before[key][coordinate]-after[key][coordinate])<=1,
       label+" moved "+key+"."+coordinate+": "+JSON.stringify({before:before[key],after:after[key]}));
    }
    assert.equal(after.overflow,false,label+" horizontal overflow");
   };
   await context.route("**/*",r=>r.request().url().startsWith(url)?r.continue():r.abort());
   await page.addInitScript(()=>{
    window.layoutEvidence={shifts:[],lcp:null};
    new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.layoutEvidence.shifts.push({time:e.startTime,value:e.value,sources:e.sources.map(s=>s.node?.nodeName)});}).observe({type:"layout-shift",buffered:true});
    new PerformanceObserver(list=>{for(const e of list.getEntries())window.layoutEvidence.lcp=e.startTime;}).observe({type:"largest-contentful-paint",buffered:true});
   });
   const cdp=await context.newCDPSession(page);
   await cdp.send("Network.enable");
   await cdp.send("Network.setCacheDisabled",{cacheDisabled:true});
   await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:400,downloadThroughput:50000,uploadThroughput:50000});
   await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
   await page.goto(url);
   await page.locator('[data-library="newfolder"]').waitFor();
   await page.waitForTimeout(1000);
   const startup=await page.evaluate(()=>({ ...window.layoutEvidence,resources:performance.getEntriesByType("resource").map(e=>({name:e.name,bytes:e.transferSize,duration:e.duration})),overflow:document.documentElement.scrollWidth>innerWidth+2}));
   assert.equal(startup.overflow,false);
   await page.screenshot({path:resolve(report,"layout-startup-"+width+".png"),fullPage:true});
   await page.locator('[data-library="newfolder"]').click();
   await page.locator("#folder-name").fill("Layout evidence");
   await page.locator("#folder-form button").click();
   await page.locator('.room-tabs [data-id="documents"]').waitFor();
   await page.getByRole("button",{name:"Folio document library",exact:true}).click();
   await page.waitForFunction(()=>document.body.dataset.surface==="library");
   const card=page.locator(".subject-card").filter({hasText:"Layout evidence"});
   const folderBefore=await card.boundingBox();
   assert.match(await card.innerText(),/0 documents/);
   await card.click();
   await page.locator('.room-tabs [data-id="documents"]').click();
   await page.locator("#folder-upload").setInputFiles({name:"layout.txt",mimeType:"text/plain",buffer:Buffer.from("Layout measurement fixture")});
   await page.waitForFunction(()=>state.files.some(f=>f.name==="layout.txt")&&!busy);
   await page.locator(".reader-name").waitFor();
   await page.screenshot({path:resolve(report,"layout-document-"+width+".png"),fullPage:true});
   const documentState=await page.evaluate(()=>({ ...window.layoutEvidence, saved:document.querySelector("#saved").textContent,overflow:document.documentElement.scrollWidth>innerWidth+2}));
   assert.equal(documentState.overflow,false);
   await page.getByRole("button",{name:"Folio document library",exact:true}).click();
   await page.waitForFunction(()=>document.body.dataset.surface==="library");
   assert.match(await card.innerText(),/1 documents/);
   const folderAfter=await card.boundingBox();
   assert.ok(folderBefore&&folderAfter);
   for(const k of ["x","y","width","height"])assert.ok(Math.abs(folderBefore[k]-folderAfter[k])<=1,"Folder card moved on document count update: "+k);
   // Import a small local fixture through the real UI. Do not alter any
   // bundled study content or bypass the learner-facing import workflow.
   const q={id:"q1",type:"single",prompt:"Choose the practice option.",options:["A","B","C","D"],correct:"A",marks:2,model:"A is correct."};
   const pack={schema:"folio-pack-v1",subject:"Layout lesson fixture",format:"Training",training:true,
    lessons:[{id:"l1",title:"Layout measurement lesson",difficulty:"Easy",topics:["Layout"],refs:[],sections:[{title:"Concept",text:"This is an offline layout fixture. ".repeat(32)}],questions:[q]}],
    mocks:[{id:"m1",title:"Layout mock",questions:[q]}]};
   await page.locator("#import-pack").setInputFiles({name:"layout-pack.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(pack))});
   await page.locator('[data-action="openlesson"][data-i="0"]').waitFor();
   await page.waitForFunction(()=>!busy&&historyStatus==="ready");
   const lessonStart=await page.evaluate(()=>performance.now());
   await page.locator('[data-action="openlesson"][data-i="0"]').click();
   await page.locator('[data-action="starttest"]').waitFor();
   const lessonNavigationMs=await page.evaluate(start=>performance.now()-start,lessonStart);
   // Cache stays disabled and CPU/network throttling remains active.
   // Reload the saved lesson route to measure actual document startup LCP.
   await page.reload();
   await page.locator('[data-action="starttest"]').waitFor();
   await page.waitForFunction(()=>historyStatus==="ready"&&!busy);
   await page.waitForTimeout(1000);
   const lessonState=await page.evaluate(()=>({...window.layoutEvidence,
    resources:performance.getEntriesByType("resource").map(e=>({name:e.name,bytes:e.transferSize,duration:e.duration})),
    overflow:document.documentElement.scrollWidth>innerWidth+2}));
   assert.equal(lessonState.overflow,false);
   await page.screenshot({path:resolve(report,"layout-lesson-"+width+".png"),fullPage:true});
   await page.evaluate(()=>scrollTo(0,0));
   const baseline=await rects();
   assert.match(baseline.saved,/saved on this device/i);
   // Drive real savedStatus/updateSaved branches with temporary diagnostic
   // state only; do not write any learner records or fake the rendered text.
   const statuses=await page.evaluate(()=>{
    const original={storageOK,historyStatus};
    const snap=()=>{
     const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
     return {header:rect(".folio-header"),brand:rect(".folio-header .brand"),status:rect(".save-state"),
      main:rect("#main"),heading:rect("#main .hero h1"),action:rect('[data-action="starttest"]'),
      saved:document.querySelector("#saved").textContent,overflow:document.documentElement.scrollWidth>innerWidth+2};
    };
    try{
     historyStatus="loading";updateSaved();const checking=snap();
     historyStatus=original.historyStatus;storageOK=false;updateSaved();const failed=snap();
     return {checking,failed};
    }finally{storageOK=original.storageOK;historyStatus=original.historyStatus;updateSaved();}
   });
   assert.match(statuses.checking.saved,/Checking local storage/);
   assert.match(statuses.failed.saved,/Save failed/);
   for(const [name,geometry] of Object.entries(statuses))
    stable(baseline,geometry,["header","brand","status","heading","action"],"Saved status "+name);
   const restored=await rects();
   stable(baseline,restored,["header","brand","status","heading","action"],"Restored status");
   await page.evaluate(()=>{
    document.querySelector('.room-tabs [aria-current="page"]').focus({preventScroll:true});
    modal("Layout drawer fixture","<p>Review without changing your lesson.</p>");
   });
   await page.locator("#drawer").waitFor();
   const drawerOpen=await rects();
   stable(baseline,drawerOpen,["header","brand","status","heading","action"],"Drawer open");
   assert.ok(await page.locator("#drawer").evaluate(el=>el.scrollWidth<=el.clientWidth+2));
   await page.screenshot({path:resolve(report,"layout-drawer-"+width+".png"),fullPage:true});
   await page.keyboard.press("Escape");
   await page.locator("#drawer").waitFor({state:"hidden"});
   await page.waitForFunction(()=>drawerOpener===null);
   const drawerClosed=await rects();
   stable(baseline,drawerClosed,["header","brand","status","heading","action"],"Drawer closed");
   assert.ok(await page.evaluate(()=>document.activeElement.matches('.room-tabs [aria-current="page"]')));
   assert.deepEqual(errors,[]);
   results.push({width,startup,documentState,folderBefore,folderAfter,lessonNavigationMs,lessonState,
     geometry:{baseline,...statuses,restored,drawerOpen,drawerClosed}});
   console.log("LAYOUT EVIDENCE "+JSON.stringify({width,startupLcpMs:startup.lcp,lessonLcpMs:lessonState.lcp,
     lessonNavigationMs,startupShiftTotal:startup.shifts.reduce((sum,e)=>sum+e.value,0),
     lessonShiftTotal:lessonState.shifts.reduce((sum,e)=>sum+e.value,0),
     stableHeaderAndDrawer:true}));
  }finally{await context.close();}
 }
}finally{
 await writeFile(resolve(report,"layout-performance.json"),JSON.stringify({profile:{latencyMs:400,bytesPerSecond:50000,cpuThrottle:4,cacheDisabled:true},scope:"Local HTTP tutor assets, including cold-cache lesson reload, folder counts, status and drawer geometry; not hosted application shell; raw shift entries, not session-window CLS",results},null,2));
 if(browser)await browser.close();
 await new Promise(r=>server.close(r));
}
