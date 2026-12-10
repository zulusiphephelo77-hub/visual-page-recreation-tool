"use strict";
const Materials = (() => {
  const decode = new TextDecoder();
  const maxEntry = 32 * 1024 * 1024;
  const maxUploadBytes = 16 * 1024 * 1024;
  const tags = (root, tag) => Array.from(root.getElementsByTagNameNS("*", tag));
  let dbName = "folio-tutor-materials";
  let connection=null;
  function setDatabase(nextName) {
    const target = nextName || "folio-tutor-materials";
    if (target === dbName) return;
    if (connection?.database) { try { connection.database.close(); } catch {} }
    connection = null;
    dbName = target;
  }
  function storageError(code,message) {
    const error=Error(message);
    error.code=code;
    return error;
  }
  function db() {
    if(connection)return connection.promise;
    const owner={promise:null,database:null};
    connection=owner;
    owner.promise=new Promise((resolve,reject)=>{
      let abandoned=false,req;
      const fail=(code,message)=>{
        abandoned=true;
        if(connection===owner)connection=null;
        reject(storageError(code,message));
      };
      try {req=indexedDB.open(dbName,1);}
      catch {fail("IDB_OPEN_FAILED","Your browser could not open study storage. Retry the operation.");return;}
      req.onblocked=()=>fail("IDB_BLOCKED","Study storage is blocked by another connection. Close other Folio tabs and retry.");
      req.onupgradeneeded=()=>{
        if(abandoned){req.transaction.abort();return;}
        req.result.createObjectStore("sources",{keyPath:"id"});
      };
      req.onerror=()=>fail("IDB_OPEN_FAILED","Your browser could not open study storage. Retry the operation.");
      req.onsuccess=()=>{
        const database=req.result;
        if(abandoned||connection!==owner){database.close();return;}
        owner.database=database;
        const clear=()=>{if(connection===owner)connection=null;};
        database.onversionchange=()=>{database.close();clear();};
        database.onclose=clear;
        resolve(database);
      };
    });
    return owner.promise;
  }
  async function storage(mode,run) {
    const database=await db();
    const message=mode==="readonly"?"Study records could not be read. Retry recovery.":"The study records could not be saved on this device. Retry the operation.";
    return new Promise((resolve,reject)=>{
      let tx;
      try {tx=database.transaction("sources",mode);}
      catch {
        if(connection?.database===database){database.close();connection=null;}
        reject(storageError("IDB_TRANSACTION_FAILED",message));return;
      }
      let req,failure;
      const abort=error=>{
        failure=error;
        try {tx.abort();} catch {reject(error);}
      };
      tx.oncomplete=()=>resolve(req.result);
      tx.onerror=tx.onabort=()=>reject(failure||storageError("IDB_TRANSACTION_FAILED",message));
      try {req=run(tx.objectStore("sources"),abort);}
      catch {
        try{tx.abort();}catch{}
        reject(storageError("IDB_TRANSACTION_FAILED",message));
      }
    });
  }
  async function archive(file) {
    const data = new Uint8Array(await file.arrayBuffer()),
      v = new DataView(data.buffer),
      u16 = i => v.getUint16(i, true),
      u32 = i => v.getUint32(i, true);
    let end = data.length - 22;
    while (end >= Math.max(0, data.length - 65557) && u32(end) !== 0x06054b50) end--;
    if (end < 0 || u32(end) !== 0x06054b50) throw Error(
      "This Office document is damaged or password-protected.");
    const entries = new Map();
    let start = u32(end + 16);
    for (let i = 0; i < u16(end + 10); i++) {
      if (u32(start) !== 0x02014b50) throw Error("Invalid Office document index.");
      let name = decode.decode(data.slice(start + 46, start + 46 + u16(start + 28)));
      entries.set(name, {
        method: u16(start + 10),
        size: u32(start + 20),
        raw: u32(start + 24),
        offset: u32(start + 42)
      });
      start += 46 + u16(start + 28) + u16(start + 30) + u16(start + 32);
    }
    return {
      names: [...entries.keys()],
      async xml(name) {
        const e = entries.get(name);
        if (!e) return null;
        if (e.raw > maxEntry) throw Error(
          "A section exceeds the reader’s size limit. Split this document into smaller files.");
        const from = e.offset + 30 + u16(e.offset + 26) + u16(e.offset + 28);
        const bytes = data.slice(from, from + e.size);
        let text;
        if (e.method === 0) text = decode.decode(bytes);
        else if (e.method === 8) text = await new Response(new Blob([bytes]).stream().pipeThrough(
          new DecompressionStream("deflate-raw"))).text();
        else throw Error("Unsupported Office document compression.");
        const doc = new DOMParser().parseFromString(text, "application/xml");
        if (doc.getElementsByTagName("parsererror").length) throw Error(
          "A document section could not be read.");
        return doc;
      }
    };
  }
  async function office(file, ext) {
    const zip = await archive(file),
      units = [];
    const block = (xml, t, join = " ") => xml ? tags(xml, t).map(n => n.textContent).join(join) : "";
    if (ext === "docx") {
      const d = await zip.xml("word/document.xml");
      if (!d) throw Error("Word document body is missing.");
      let section = "Document",
        parts = [];
      const flush = () => {
        if (parts.length) units.push({
          ref: section,
          text: parts.join("\n")
        });
        parts = [];
      };
      for (const p of tags(d, "p")) {
        const s = block(p, "t", "").trim();
        if (!s) continue;
        const style = tags(p, "pStyle")[0];
        if (style && /heading|title/i.test(style.getAttribute("w:val") || "")) {
          flush();
          section = s;
        }
        parts.push(s);
      }
      flush();
    } else if (ext === "pptx") {
      const list = zip.names.filter(x => /^ppt\/slides\/slide\d+\.xml$/.test(x)).sort((a, b) => a
        .localeCompare(b, "en", {
          numeric: true
        }));
      const presentation = await zip.xml("ppt/presentation.xml"),
        rels = await zip.xml("ppt/_rels/presentation.xml.rels");
      let order = list;
      if (presentation && rels) {
        const lookup = new Map(tags(rels, "Relationship").map(x => [x.getAttribute("Id"), x.getAttribute(
          "Target")]));
        const ordered = tags(presentation, "sldId").map(x => lookup.get(x.getAttribute("r:id"))).filter(
          Boolean).map(x => x.startsWith("/") ? x.slice(1) : "ppt/" + x);
        if (ordered.length) order = ordered;
      }
      for (const [i, name] of order.entries()) units.push({
        ref: "Slide " + (i + 1),
        text: block(await zip.xml(name), "t", "\n")
      });
    } else {
      const strings = await zip.xml("xl/sharedStrings.xml"),
        shared = strings ? tags(strings, "si").map(si => block(si, "t", "")) : [];
      const book = await zip.xml("xl/workbook.xml"),
        relationships = await zip.xml("xl/_rels/workbook.xml.rels");
      if (!book || !relationships) throw Error("Workbook index is missing.");
      const rels = new Map(tags(relationships, "Relationship").map(x => [x.getAttribute("Id"), x.getAttribute(
        "Target")]));
      for (const sheet of tags(book, "sheet")) {
        const target = rels.get(sheet.getAttribute("r:id"));
        if (!target) continue;
        const d = await zip.xml(target[0] === "/" ? target.slice(1) : "xl/" + target);
        if (!d) continue;
        const text = tags(d, "row").map(row => tags(row, "c").map(c => {
          const val = tags(c, "v")[0]?.textContent ?? "",
            t = c.getAttribute("t");
          return c.getAttribute("r") + "=" + (t === "s" ? shared[Number(val)] ?? "" : t ===
            "inlineStr" ? block(c, "t", "") : val || block(c, "f"));
        }).join("  ")).join("\n");
        units.push({
          ref: "Sheet " + sheet.getAttribute("name"),
          text
        });
      }
    }
    return units;
  }
  async function canvasImage(file) {
    const bmp = await createImageBitmap(file),
      s = Math.min(1, 1700 / Math.max(bmp.width, bmp.height)),
      c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * s));
    c.height = Math.max(1, Math.round(bmp.height * s));
    const ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return c.toDataURL("image/jpeg", .82);
  }
  async function read(file, ask, progress) {
    if (typeof file?.size === "number" && file.size > maxUploadBytes) {
      throw Error(file.name + " exceeds the 16 MB per-file limit (" + (file.size / 1048576).toFixed(1) + " MB). Split or compress the file and retry.");
    }
    const ext = file.name.split(".").pop().toLowerCase();
    let units;
    if (["docx", "pptx", "xlsx"].includes(ext)) units = await office(file, ext);
    else if (ext === "pdf") {
      const base = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";
      let pdfjs;
      try {
        pdfjs = await import(base + "pdf.min.mjs");
      } catch {
        throw Error("The PDF reader could not load. Reconnect and retry, or add the pages as images.");
      }
      pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        isEvalSupported: false,
        useSystemFonts: true
      }).promise;
      units = [];
      try {
        for (let i = 1; i <= doc.numPages; i++) {
          progress(file.name + " · page " + i + " of " + doc.numPages);
          const page = await doc.getPage(i),
            content = await page.getTextContent();
          let text = content.items.filter(x => "str" in x).map(x => x.str + (x.hasEOL ? "\n" : " ")).join("")
            .trim();
          if (text.length < 16) {
            const original = page.getViewport({
                scale: 1
              }),
              viewport = page.getViewport({
                scale: Math.min(2, 1600 / Math.max(original.width, original.height))
              });
            const canvas = document.createElement("canvas");
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            await page.render({
              canvasContext: canvas.getContext("2d"),
              viewport
            }).promise;
            const result = await ask("transcribe", {}, canvas.toDataURL("image/jpeg", .82));
            text = result.text;
          }
          units.push({
            ref: "Page " + i,
            text
          });
          page.cleanup();
        }
      } finally {
        await doc.destroy();
      }
    } else if (["jpg", "jpeg", "png", "webp", "gif", "bmp"].includes(ext)) {
      const result = await ask("transcribe", {}, await canvasImage(file));
      units = [{
        ref: "Image 1",
        text: result.text
      }];
    } else if (["txt", "md", "csv", "tsv", "json", "py", "cpp", "c", "h", "cs", "java", "js", "jsx", "ts", "tsx", "go", "rs", "sql", "r", "css", "html", "xml", "yaml", "yml", "sh", "log"].includes(
        ext)) {
      const raw = await file.text();
      if (ext === "md" && /^#{1,6}\s+\S/m.test(raw)) {
        units = [];
        let heading = "", parts = [], inFence = false, idx = 0;
        const flush = () => {
          const text = parts.join("\n").trim();
          if (text) units.push({ ref: heading || "Section " + (++idx), text });
          parts = [];
        };
        for (const line of raw.split(/\r?\n/)) {
          if (/^\s*(?:```|~~~)/.test(line)) inFence = !inFence;
          const match = !inFence && line.match(/^#{1,6}\s+(.+?)\s*#*$/);
          if (match) {
            flush();
            heading = match[1].trim().slice(0, 120);
          }
          parts.push(line);
        }
        flush();
      } else {
        units = raw.split(/\n\s*\n/).filter(t => t.trim()).map((text, i) => ({
          ref: "Section " + (i + 1),
          text
        }));
      }
    } else throw Error("Choose a PDF, modern Office document, image or plain-text file.");
    units = units.filter(u => typeof u.text === "string" && u.text.trim());
    if (!units.length) throw Error("No readable material was found in " + file.name + ".");
    return units;
  }
  return {
    read,
    add: (doc,guard) => storage("readwrite", (s,abort) => {
      if (!guard) return s.add(doc);
      // Scan the original workspace under the same exclusive transaction
      // as the insert. A concurrent insert cannot interleave this check.
      const read=s.openCursor(IDBKeyRange.bound("attempt/"+doc.scope+"/","attempt/"+doc.scope+"/\uffff"));
      read.onsuccess=()=>{
        try {
          const cursor=read.result;
          if (cursor) {
            guard(cursor.value,cursor.primaryKey);
            cursor.continue();
          } else {
            guard(null,null);
            s.add(doc);
          }
        } catch(error){abort(error);}
      };
      return read;
    }),
    attemptKeys: scope => storage("readonly", s => s.getAllKeys(IDBKeyRange.bound("attempt/"+scope+"/","attempt/"+scope+"/\uffff"))),
    put: (doc,guard) => storage("readwrite", (s,abort) => {
      if (!guard) return s.put(doc);
      // Read and conditionally write under the same exclusive IDB transaction.
      // The guard must be synchronous; no network or external await here.
      const read=s.get(doc.id);
      read.onsuccess=()=>{
        try {guard(read.result);s.put(doc);}
        catch(error){abort(error);}
      };
      return read;
    }),
    get: id => storage("readonly", s => s.get(id)),
    getAll: () => storage("readonly", s => s.getAll()),
    setDatabase,
    getDatabase: () => dbName,
    readFromDatabase: name => new Promise(resolve => {
      try {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains("sources")) req.result.createObjectStore("sources", { keyPath: "id" });
        };
        req.onerror = req.onblocked = () => resolve([]);
        req.onsuccess = () => {
          const database = req.result;
          try {
            const tx = database.transaction("sources", "readonly");
            const all = tx.objectStore("sources").getAll();
            tx.oncomplete = () => { database.close(); resolve(all.result || []); };
            tx.onerror = tx.onabort = () => { database.close(); resolve([]); };
          } catch { database.close(); resolve([]); }
        };
      } catch { resolve([]); }
    }),
    remove: (id,guard) => storage("readwrite", (s,abort) => {
      if (!guard) return s.delete(id);
      // Recheck at transaction execution, not just before opening the DB.
      const read=s.get(id);
      read.onsuccess=()=>{
        try {guard();s.delete(id);}
        catch(error){abort(error);}
      };
      return read;
    })
  };
})();
