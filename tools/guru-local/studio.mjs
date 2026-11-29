import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { runGuru } from "./guru.mjs";

const HOST = "127.0.0.1";
const PORT = 8765;
const ORIGIN = "http://" + HOST + ":" + PORT;
const MAX_BODY = 12 * 1024 * 1024;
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
        if (!body || !["rewrite", "vision"].includes(body.mode) || typeof body.input !== "string" || !body.input.trim() || body.input.length > 6000) return json(400, { error: "Enter 1–6000 characters and select a valid mode." });
        let image;
        if (body.mode === "vision") {
          if (typeof body.image !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.image)) return json(400, { error: "Select a JPEG or PNG." });
          image = Buffer.from(body.image, "base64");
          if (image.length > 8 * 1024 * 1024) return json(413, { error: "Photo must be 8 MB or smaller." });
        } else if (body.image !== undefined) return json(400, { error: "Rewrite cannot accept a photo." });
        const result = await infer(body.mode, body.input, image);
        return json(200, result);
      } catch {
        return json(502, { error: "Guru could not produce a valid draft. Check that Ollama is running, the local model is downloaded, and the input is valid." });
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
  server.listen(PORT, HOST, () => console.log("Guru Studio: " + ORIGIN));
}
