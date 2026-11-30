import { build } from "esbuild";
import { rm } from "node:fs/promises";
const target = new URL("./.pdf-smoke-generated.mjs",import.meta.url);
try {
 await build({entryPoints:[new URL("./pdf-smoke-entry.ts",import.meta.url).pathname],outfile:target.pathname,bundle:true,platform:"node",format:"esm",target:"node20",packages:"external"});
 await import(target.href);
} finally { await rm(target,{force:true}); }
