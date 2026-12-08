import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";

// Measure emitted client assets, never server bundles or runtime secrets.
// These are total assets, not initial-route network transfer measurements.
const root=".output/public";
const offline="folio-release/Folio_SDS600_Offline.html";
function walk(dir){
 return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
   const path=join(dir,entry.name);
   return entry.isDirectory()?walk(path):entry.isFile()?[path]:[];
 });
}
function measure(path){
 const bytes=readFileSync(path);
 return {path:relative(root,path),rawBytes:bytes.length,gzipBytes:gzipSync(bytes).length};
}
const assets=walk(join(root,"assets")).filter(p=>/\.(js|mjs|css)$/.test(p)).sort().map(measure);
const js=assets.filter(a=>/\.(js|mjs)$/.test(a.path));
const css=assets.filter(a=>a.path.endsWith(".css"));
assert.ok(js.length&&css.length,"Expected generated browser JavaScript and CSS");
const sum=(list,key)=>list.reduce((n,a)=>n+a[key],0);
const totals={hostedJsGzipBytes:sum(js,"gzipBytes"),hostedCssGzipBytes:sum(css,"gzipBytes"),offlineHtmlBytes:readFileSync(offline).length};
const baseline={hostedJsGzipBytes:190200,hostedCssGzipBytes:12310,offlineHtmlBytes:289035};
const budgets={hostedJsGzipBytes:210000,hostedCssGzipBytes:15000,offlineHtmlBytes:320000};
const delta=Object.fromEntries(Object.keys(totals).map(k=>[k,totals[k]-baseline[k]]));
const exceeded=Object.keys(budgets).filter(k=>totals[k]>budgets[k]);
const report={baselineSource:"PR 28 CI build log; gzip values rounded by build logger",baseline,budgets,totals,delta,exceeded,assets,
  notes:"Total emitted compressed assets are not route transfer size. Offline browser timings are reported separately; no hardware timing threshold."};
mkdirSync("folio-browser-report",{recursive:true});
writeFileSync("folio-browser-report/performance.json",JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
assert.deepEqual(exceeded,[],"Production resource budget exceeded; inspect performance report");
