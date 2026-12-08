import assert from "node:assert/strict";
import {readdirSync,readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {join,relative} from "node:path";

// Build-only synthetic values; never read or report real environment secrets.
const canaries={
  "LOVABLE_API_KEY": "folio-build-canary-gateway-key-79-not-real",
  "FOLIO_AI_USER_IDS": "folio-build-canary-private-allowlist-79",
  "SUPABASE_SERVICE_ROLE_KEY": "folio-build-canary-service-role-79-not-real"
};
function inspect(text){
 const findings=[];
 for(const [label,value] of Object.entries(canaries))if(text.includes(value))findings.push(label+" canary");
 if(/\bsb_secret_[A-Za-z0-9_-]{20,}\b/.test(text))findings.push("Supabase secret-key-shaped string");
 for(const match of text.matchAll(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g)){
  try{
   const payload=JSON.parse(Buffer.from(match[0].split(".")[1],"base64url").toString("utf8"));
   if(payload.role==="service_role")findings.push("Supabase service-role JWT");
  }catch{}
 }
 return [...new Set(findings)];
}
const fakeJwt=role=>"eyJhbGciOiJIUzI1NiJ9."+Buffer.from(JSON.stringify({role})).toString("base64url")+".notreal";
assert.deepEqual(inspect(canaries.LOVABLE_API_KEY),["LOVABLE_API_KEY canary"]);
assert.deepEqual(inspect(fakeJwt("service_role")),["Supabase service-role JWT"]);
assert.deepEqual(inspect(fakeJwt("anon")),[]);
assert.deepEqual(inspect("sb_publishable_example12345678901234567890"),[]);
assert.deepEqual(inspect("sb_secret_example12345678901234567890"),["Supabase secret-key-shaped string"]);
function walk(dir){
 return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const path=join(dir,entry.name);
  return entry.isDirectory()?walk(path):entry.isFile()?[path]:[];
 });
}
const root=".output/public";
const files=[...walk(root).filter(p=>/\.(?:js|mjs|cjs|html|css|json|map|txt|svg|xml|webmanifest)$/i.test(p)),"folio-release/Folio_SDS600_Offline.html"];
assert.ok(files.some(p=>p.startsWith(join(root,"assets"))&&/\.m?js$/.test(p)),"No client JS to inspect");
const findings=files.flatMap(path=>inspect(readFileSync(path,"utf8")).map(kind=>({path:relative(".",path),kind})));
const report={filesScanned:files.length,findings,scope:"Emitted public text assets and standalone HTML; synthetic server-only canaries, secret-shaped Supabase strings and service-role JWT payloads. Not an exhaustive secret scanner or live deployment verification."};
mkdirSync("folio-browser-report",{recursive:true});
writeFileSync("folio-browser-report/client-security.json",JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
assert.deepEqual(findings,[],"Potential credential exposure in public artifacts; inspect filenames locally, not secret values.");
