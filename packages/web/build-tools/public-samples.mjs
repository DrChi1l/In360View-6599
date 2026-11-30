import { build } from "esbuild";
import { rm } from "node:fs/promises";
const target=new URL("./.public-samples-generated.mjs",import.meta.url);
try{
 await build({entryPoints:[new URL("./public-samples-entry.ts",import.meta.url).pathname],outfile:target.pathname,bundle:true,platform:"node",format:"esm",target:"node20",packages:"external"});
 await import(target.href);
}finally{await rm(target,{force:true});}
