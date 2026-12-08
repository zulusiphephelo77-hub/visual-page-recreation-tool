import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
const report=resolve("folio-browser-report");
const {runs}=JSON.parse(await readFile(resolve(report,"persona-runs.json"),"utf8"));
const profiles=["impatient","skeptical","mobile","non-native","breaker"];
const base=["fresh-library","document","lesson","assessment","completed","reload"];
const extra={impatient:["rapid-navigation"],skeptical:["quota-warning"],mobile:[],"non-native":[],breaker:["invalid-pack","long-answer","interrupted-submission","second-tab"]};
assert.equal(runs.length,10);
const findings=[];
for(const profile of profiles)for(const round of [1,2]){
 const matches=runs.filter(r=>r.profile===profile&&r.round===round);
 assert.equal(matches.length,1);
 const r=matches[0];
 assert.equal(r.status,"passed");assert.deepEqual(r.errors,[]);assert.deepEqual(r.externalRequests,[]);
 assert.deepEqual([...r.checkpoints].sort(),[...base,...extra[profile]].sort());
 assert.equal(r.screenshots.length,r.checkpoints.length);
 for(const label of r.checkpoints){
  const name="persona-"+round+"-"+profile+"-"+label+".png";
  assert.ok(r.screenshots.includes(name));
  const png=await readFile(resolve(report,name));
  assert.ok(png.length>100);
  assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 }
 const max=profile==="breaker"?5:2;
 assert.deepEqual(r.result,{earned:max,max,markedMax:max,exactReload:true,attemptCount:1});
 if(profile==="mobile")assert.deepEqual(r.throttle,{latencyMs:400,bytesPerSecond:50000,cpu:4});
 findings.push({round,profile,status:"accepted",screenshots:r.screenshots.length});
}
await writeFile(resolve(report,"persona-evidence-review.json"),JSON.stringify({kind:"separate automated evidence checker, not independent human usability review",findings},null,2));
console.log("PASS separate evidence checker: 5 automated personas, two fresh runs each, complete screenshots and exact reload outcomes");
