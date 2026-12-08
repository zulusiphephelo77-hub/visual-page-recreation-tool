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
   await page.locator('.room-tabs [data-id="documents"]').click();
   await page.locator("#folder-upload").setInputFiles({name:"layout.txt",mimeType:"text/plain",buffer:Buffer.from("Layout measurement fixture")});
   await page.waitForFunction(()=>state.files.some(f=>f.name==="layout.txt")&&!busy);
   await page.locator(".reader-name").waitFor();
   await page.screenshot({path:resolve(report,"layout-document-"+width+".png"),fullPage:true});
   const documentState=await page.evaluate(()=>({ ...window.layoutEvidence, saved:document.querySelector("#saved").textContent,overflow:document.documentElement.scrollWidth>innerWidth+2}));
   assert.equal(documentState.overflow,false);
   results.push({width,startup,documentState});
  }finally{await context.close();}
 }
}finally{
 await writeFile(resolve(report,"layout-performance.json"),JSON.stringify({profile:{latencyMs:400,bytesPerSecond:50000,cpuThrottle:4,cacheDisabled:true},scope:"Local HTTP tutor assets, not hosted application shell; raw shift entries, not session-window CLS",results},null,2));
 if(browser)await browser.close();
 await new Promise(r=>server.close(r));
}
