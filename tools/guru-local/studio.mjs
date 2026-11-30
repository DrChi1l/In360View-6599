import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { runGuru, GuruModelError } from "./guru.mjs";
import { taskFor, MODEL, CONTEXT } from "./tasks.mjs";

const HOST = "127.0.0.1";
const PORT = 8765;
const ORIGIN = "http://" + HOST + ":" + PORT;
const MAX_BODY = 24 * 1024 * 1024;
const page = new URL("./studio.html", import.meta.url);
const script = new URL("./studio.js", import.meta.url);

export function createGuruStudio({ infer = runGuru } = {}) {
  let busy = false;
  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    const json = (status, value) => { res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(value)); };
    if (req.headers.host !== HOST + ":" + PORT) return json(403, { error: "Invalid host." });
    try {
      if (req.method === "GET" && (req.url === "/" || req.url === "/studio.js")) {
        const isScript = req.url === "/studio.js";
        res.writeHead(200, { "Content-Type": isScript ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8" });
        res.end(await readFile(isScript ? script : page));
        return;
      }
      if (req.method !== "POST" || req.url !== "/analyse") return json(404, { error: "Not found." });
      if (req.headers.origin !== ORIGIN || req.headers["content-type"] !== "application/json") return json(403, { error: "Local Studio requests only." });
      if (busy) return json(429, { error: "Guru is already analysing an item." });
      busy = true;
      try {
        const size = Number(req.headers["content-length"] ?? 0);
        if (size > MAX_BODY) { req.resume(); return json(413, { error: "Request too large." }); }
        let bytes = 0;
        const chunks = [];
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > MAX_BODY) { req.destroy(); return; }
          chunks.push(chunk);
        }
        let body;
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
        catch { return json(400, { error: "Invalid JSON." }); }
        if (!body || !taskFor(body.mode) || typeof body.input !== "string" || !body.input.trim() || body.input.length > 6000) return json(400, { error: "Enter 1–6000 characters and select a valid mode." });
        const count=taskFor(body.mode).images;
        const supplied=body.images??(body.image===undefined?[]:[body.image]);
        if(!Array.isArray(supplied)||supplied.length!==count)return json(400,{error:"This task needs "+count+" photo(s)."});
        const images=[];
        for(const encoded of supplied){
          if(typeof encoded!=="string"||! /^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return json(400,{error:"Select a JPEG or PNG."});
          const image=Buffer.from(encoded,"base64");
          if(image.length>8*1024*1024)return json(413,{error:"Each photo must be 8 MB or smaller."});
          images.push(image);
        }
        const image=count===0?undefined:count===1?images[0]:images;
        const result = await infer(body.mode, body.input, image);
        return json(200, result);
      } catch(error) {
        return json(502, { error: error instanceof GuruModelError ? error.message : "Guru could not produce a valid draft. Check the input and photo format." });
      } finally { busy = false; }
    } catch {
      if (!res.headersSent) return json(500, { error: "Studio could not complete the request." });
      res.end();
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createGuruStudio();
  server.requestTimeout = 30000;
  server.headersTimeout = 10000;
  server.listen(PORT, HOST, () => console.log("Guru Studio: " + ORIGIN+" | "+MODEL+" | context "+CONTEXT));
}
