import { chromium } from "playwright";
import assert from "node:assert/strict";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";

const origin="https://visual-page-recreation-tool.lovable.app";
const report=resolve("folio-hosted-report");
await mkdir(report,{recursive:true});
const results={origin,checkedAt:new Date().toISOString(),status:"running",headers:[],checkpoints:[],blockedRequests:{external:0,nonRead:0},notes:["Fresh isolated signed-out context. No real credentials, AI calls, account mutations or learner data.","Headers and performance are observations of deployed revision; no assertion that it matches the current Git commit."]};
let browser;
try{
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true,serviceWorkers:"block"});
 try{
  // No POST, PUT, PATCH, DELETE, or third-party requests are sent. The
  // signed-out local pack flow must not depend on inference or authentication.
  await context.route("**/*",route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin){results.blockedRequests.external++;return route.abort();}
   if(!["GET","HEAD"].includes(req.method())){results.blockedRequests.nonRead++;return route.abort();}
   return route.continue();
  });
  await context.addInitScript(()=>{
   window.folioHostedMetrics={lcp:null,shifts:[]};
   new PerformanceObserver(list=>{for(const e of list.getEntries())window.folioHostedMetrics.lcp=e.startTime;}).observe({type:"largest-contentful-paint",buffered:true});
   new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.folioHostedMetrics.shifts.push(e.value);}).observe({type:"layout-shift",buffered:true});
  });
  const page=await context.newPage();
  const capture=async(path,response)=>{
   assert.ok(response&&response.ok(),"HTTP failure on "+path);
   assert.equal(new URL(response.url()).origin,origin);
   const headers=await response.allHeaders();
   const names=["content-type","content-security-policy","content-security-policy-report-only","strict-transport-security","x-content-type-options","x-frame-options","referrer-policy","permissions-policy","cache-control"];
   results.headers.push({path,status:response.status(),headers:Object.fromEntries(names.map(name=>[name,headers[name]??null]))});
  };
  const metrics=()=>({lcpMs:window.folioHostedMetrics.lcp,rawShiftSum:window.folioHostedMetrics.shifts.reduce((sum,v)=>sum+v,0),
   navigation:performance.getEntriesByType("navigation").map(e=>({duration:e.duration,transferSize:e.transferSize})),
   resourceTransferBytes:performance.getEntriesByType("resource").reduce((sum,e)=>sum+e.transferSize,0)});
  // Functions supplied to evaluate must be self-contained; metrics above
  // refers only to globals installed in each browsing context.
  const home=await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
  await capture("/",home);
  const selector='iframe[title="Folio exam tutor workspace"]';
  const tutor=page.frameLocator(selector);
  await tutor.locator('[data-library="newfolder"]').waitFor({timeout:45000});
  const frame=await page.locator(selector).elementHandle().then(el=>el.contentFrame());
  assert.ok(frame);
  assert.equal(await tutor.locator(".subject-card").count(),0);
  const direct=await context.request.get(origin+"/exam-tutor/index.html",{maxRedirects:0,timeout:20000});
  assert.ok(direct.ok(),"Direct tutor asset unavailable");
  const directHeaders=direct.headers();
  results.headers.push({path:"/exam-tutor/index.html",status:direct.status(),headers:Object.fromEntries(["content-type","content-security-policy","x-content-type-options","x-frame-options","cache-control"].map(name=>[name,directHeaders[name]??null]))});
  await page.waitForTimeout(1000);
  results.metrics={shell:await page.evaluate(metrics),tutor:await frame.evaluate(metrics)};
  await page.screenshot({path:resolve(report,"signed-out-library.png"),fullPage:true});
  results.checkpoints.push("signed-out host and fresh library");
  const q={id:"q",type:"single",prompt:"Choose the local practice answer.",options:["A","B","C","D"],correct:"A",marks:2,model:"A is correct."};
  const pack={schema:"folio-pack-v1",subject:"Hosted smoke fixture",format:"Training",training:true,
    lessons:[{id:"lesson",title:"Local practice",topics:["Practice"],refs:[],sections:[{title:"Practice",text:"Choose A."}],questions:[q]}],
    mocks:[{id:"mock",title:"Mock practice",questions:[q]}]};
  await context.setOffline(true);
  await tutor.locator("#import-pack").setInputFiles({name:"hosted-smoke.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(pack))});
  await tutor.locator('[data-action="openlesson"][data-i="0"]').waitFor();
  await tutor.locator('[data-action="openlesson"][data-i="0"]').click();
  await tutor.locator('[data-action="starttest"]').click();
  await tutor.locator(".option").filter({hasText:"A"}).first().locator("input").check();
  await tutor.locator('[data-action="submit"]').click();
  await tutor.locator("#attempt-picker").waitFor();
  await frame.waitForFunction(()=>!busy&&historyStatus==="ready");
  const exported=async()=>{
   const [file]=await Promise.all([page.waitForEvent("download"),tutor.locator('[data-library="export-attempt"]').click()]);
   return JSON.parse(await readFile(await file.path(),"utf8"));
  };
  const attempt=await exported();
  assert.equal(attempt.result.earned,2);
  assert.equal(attempt.result.markedMax,2);
  assert.deepEqual(Object.values(attempt.answers),["A"]);
  await page.screenshot({path:resolve(report,"offline-local-result.png"),fullPage:true});
  results.checkpoints.push("local marking with network offline");
  await context.setOffline(false);
  const auth=await page.goto(origin+"/auth",{waitUntil:"domcontentloaded"});
  await capture("/auth",auth);
  await page.getByRole("heading",{name:"Sign in to Folio"}).waitFor();
  await page.getByLabel("Password",{exact:true}).waitFor();
  await page.getByRole("link",{name:"Continue to study workspace"}).click();
  await tutor.locator(".subject-card").filter({hasText:"Hosted smoke fixture"}).waitFor();
  results.checkpoints.push("sign-in escape without credentials");
  const reset=await page.goto(origin+"/reset-password",{waitUntil:"domcontentloaded"});
  await capture("/reset-password",reset);
  await page.getByText(/Open the reset link from your email|Account recovery is unavailable/).waitFor();
  assert.equal(await page.getByRole("button",{name:"Save new password"}).count(),0);
  await page.getByRole("link",{name:"Continue studying"}).click();
  await tutor.locator(".subject-card").filter({hasText:"Hosted smoke fixture"}).click();
  await tutor.locator('.room-tabs [data-id="results"]').click();
  await tutor.locator("#attempt-picker").waitFor();
  assert.deepEqual(await exported(),attempt);
  results.checkpoints.push("signed-out reset guarded; original local result recovered");
  results.status="passed";
 }finally{await context.close();}
}catch(error){results.status="failed";results.failure=error instanceof Error?error.message:String(error);throw error;}
finally{
 await writeFile(resolve(report,"hosted-smoke.json"),JSON.stringify(results,null,2));
 console.log(JSON.stringify(results,null,2));
 if(browser)await browser.close();
}
