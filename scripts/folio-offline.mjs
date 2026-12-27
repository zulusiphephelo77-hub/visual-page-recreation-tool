import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {gzipSync,gunzipSync} from "node:zlib";
import {Script} from "node:vm";
import assert from "node:assert/strict";
import {minifySync} from "vite";
const base=new URL("../public/exam-tutor/",import.meta.url);
const read=name=>readFileSync(new URL(name,base),"utf8").replace(/\r\n/g,"\n");
const compactCss=css=>css.replace(/\/\*[\s\S]*?\*\//g,"").replace(/\s*\n\s*/g,"").replace(/\s*([{};,])\s*/g,"$1").replace(/:\s+/g,":").replace(/;}/g,"}");
// Compact non-legacy classic scripts (local-only mangle, no cross-file constant folding, archives untouched).
const compactJs=(js,name)=>{
 const {code,errors}=minifySync(name,js,{module:false,compress:false,mangle:{toplevel:false}});
 assert.deepEqual(errors||[],[],"Failed to compact "+name);
 new Script(code,{filename:name});
 return code;
};
let html=read("index.html");
// Advanced motion/reordering are optional hosted enhancements. The offline edition
// keeps its native confirmation fallback and core source controls without these assets.
const onlineEnhancements = new Set(["micro.css","micro.js"]);
html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,name)=>onlineEnhancements.has(name)?"":"<style>"+compactCss(read(name))+"</style>");
// The scripts are embedded below in their original order; no placeholder nodes are needed.
html=html.replace(/^\s*<script defer src="([^"]+)"><\/script>\r?\n/gm,"");
const scripts=[...read("index.html").matchAll(/<script defer src="([^"]+)"><\/script>/g)].map(m=>m[1]).filter(name=>!onlineEnhancements.has(name));
// Preserve every byte of archive source; inflate only when the archive opens.
const legacy=["sds600-v2.js","sds600-memo.js","sds600-modes.js"].map(name=>{
 const source=readFileSync(new URL(name,base));
 const encoded=gzipSync(source,{level:9}).toString("base64");
 assert.deepEqual(gunzipSync(Buffer.from(encoded,"base64")),source,"Archive round trip: "+name);
 return '<script type="application/octet-stream" data-legacy="'+name+'" data-encoding="gzip-base64">'+encoded+'</script>';
}).join("\n");
html=html.replace("</body>",legacy+'<p class="caption" style="padding:12px">Offline edition: keep this file at the same location and use Download JSON frequently. Browser storage is device/profile specific. Bundled study packs need no network; live AI and remote PDF extraction are unavailable offline.</p>'+scripts.map(name=>"<script>\n"+compactJs(read(name),name).replace(/<\/script/gi,"<\\/script")+"\n</script>").join("\n")+"</body>");
mkdirSync("folio-release",{recursive:true});
writeFileSync(resolve("folio-release/Folio_SDS600_Offline.html"),html);
console.log("Created folio-release/Folio_SDS600_Offline.html ("+Buffer.byteLength(html)+" bytes)");
