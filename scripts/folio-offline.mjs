import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
const base=new URL("../public/exam-tutor/",import.meta.url);
const read=name=>readFileSync(new URL(name,base),"utf8");
let html=read("index.html");
html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,name)=>"<style>"+read(name)+"</style>");
// The scripts are embedded below in their original order; no placeholder nodes are needed.
html=html.replace(/^\s*<script defer src="([^"]+)"><\/script>\r?\n/gm,"");
const scripts=[...read("index.html").matchAll(/<script defer src="([^"]+)"><\/script>/g)].map(m=>m[1]);
const legacy=["sds600-v2.js","sds600-memo.js","sds600-modes.js"].map(name=>'<script type="application/json" data-legacy="'+name+'">'+JSON.stringify(read(name)).replace(/</g,"\\u003c")+'</script>').join("\n");
html=html.replace("</body>",legacy+'<p class="caption" style="padding:12px">Offline edition: keep this file at the same location and use Download JSON frequently. Browser storage is device/profile specific. Bundled study packs need no network; live AI and remote PDF extraction are unavailable offline.</p>'+scripts.map(name=>"<script>\n"+read(name).replace(/<\/script/gi,"<\\/script")+"\n</script>").join("\n")+"</body>");
mkdirSync("folio-release",{recursive:true});
writeFileSync(resolve("folio-release/Folio_SDS600_Offline.html"),html);
console.log("Created folio-release/Folio_SDS600_Offline.html ("+Buffer.byteLength(html)+" bytes)");
