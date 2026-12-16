import { build } from "esbuild";
import { readFile, readdir, writeFile } from "node:fs/promises";
const out=process.argv[2];
if(!out)throw new Error("Run the web preview build with VITE_REPORT_TEMPLATE_STUDIO=1, then pass a destination HTML filename.");
const file=name=>readFile(new URL("../public/"+name,import.meta.url));
const image=async(name,type)=>"data:"+type+";base64,"+(await file(name)).toString("base64");
const result=await build({entryPoints:["build-tools/report-template-review.tsx"],bundle:true,minify:true,platform:"browser",format:"iife",jsx:"automatic",write:false,define:{
 "process.env.NODE_ENV":JSON.stringify("production"),
 __REVIEW_LOGO__:JSON.stringify(await image("images/logo-wordmark.png","image/png")),
 __REVIEW_HOUSE__:JSON.stringify(await image("images/template-studio-fictional-house.jpg","image/jpeg")),
}});
const assets=await readdir("dist/assets");
const css=await Promise.all(assets.filter(n=>/^index-.*\.css$/.test(n)).map(n=>readFile("dist/assets/"+n,"utf8")));
let styles=css.join("\n");
for(const weight of [400,500,600,700,800])styles=styles.replaceAll("/fonts/poppins-"+weight+".woff2",await image("fonts/poppins-"+weight+".woff2","font/woff2"));
styles=styles.replace(/url\((["']?)\/[^)'"]+\1\)/g,"none");
const html=`<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; font-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'"><title>In360View | Private Template Review</title><style>${styles}
@media print{@page{size:A4;margin:14mm}.review-header,#app form,#app aside>h2,#app aside>p,#app section>header{display:none!important}#app main,#app section,#app aside{display:block!important;margin:0!important;padding:0!important;background:white!important;border:0!important;position:static!important}#app aside>div{transform:scale(1.45);transform-origin:top center;box-shadow:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style></head><body><div id="app"></div><script>${result.outputFiles[0].text.replace(/<\/script/gi,"<\\/script")}</script></body></html>`;
await writeFile(out,html);
