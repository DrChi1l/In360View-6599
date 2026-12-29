import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
const read=(path:string)=>JSON.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
test("allow only the verified In360View application to use website Password AutoFill",()=>{
 expect(read("../public/apple-app-site-association.json")).toEqual({webcredentials:{apps:["B4TW9L797R.uk.co.in360view.app"]}});
 const config=read("../../mobile/app.json");
 expect(config.expo.ios.bundleIdentifier).toBe("uk.co.in360view.app");
 expect(config.expo.ios.associatedDomains).toEqual(["webcredentials:www.in360view.co.uk","webcredentials:in360view.co.uk"]);
});
test("serve the association document without an SPA fallback or redirect",()=>{
 for(const file of ["../vercel.json","../../../vercel.json"]){
  const config=read(file);
  for(const path of ["/.well-known/apple-app-site-association","/apple-app-site-association"]){
   const index=config.rewrites.findIndex((r:{source:string})=>r.source===path);
   expect(index).toBeGreaterThanOrEqual(0);
   expect(index).toBeLessThan(config.rewrites.findIndex((r:{source:string})=>r.source==="/(.*)"));
   expect(config.rewrites[index].destination).toBe("/apple-app-site-association.json");
   expect(config.headers.find((r:{source:string})=>r.source===path).headers).toContainEqual({key:"Content-Type",value:"application/json"});
  }
 }
});
