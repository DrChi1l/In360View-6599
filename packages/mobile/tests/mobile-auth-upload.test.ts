import {test,expect} from "bun:test";
import {base64Url,createPkceCallback} from "../lib/mobile-auth-flow";
import {parallelPair,uploadWithRetry} from "../lib/photo-upload";
test("PKCE redirects accept only a code at the exact app callback",()=>{expect(base64Url("a+/=")).toBe("a-_");expect(createPkceCallback("in360view://auth/callback?code=abc")).toBe("abc");for(const url of ["https://evil.test/?code=x","in360view://other/callback?code=x","in360view://auth/callback?code=x&code=y","in360view://auth/callback#access_token=x","in360view://auth/callback?error=access_denied"])expect(()=>createPkceCallback(url)).toThrow();});
test("retry transient upload but not authorization failures",async()=>{let n=0;await uploadWithRetry(async()=>({ok:++n===2,status:n===2?200:503}),async()=>{});expect(n).toBe(2);n=0;await expect(uploadWithRetry(async()=>{n++;return {ok:false,status:403};},async()=>{})).rejects.toThrow();expect(n).toBe(1);});
test("one failed photo does not discard the other",async()=>{const results=await parallelPair([1,2],async n=>{if(n===1)throw Error("offline");return n;});expect(results[0].status).toBe("rejected");expect(results[1]).toEqual({status:"fulfilled",value:2});await expect(parallelPair([1,2,3],async n=>n)).rejects.toThrow();});

import {mayPublish,isRecipientRole,filterRecipients,recipientEmails} from "../lib/client-delivery";
import {test as deliveryTest,expect as deliveryExpect} from "bun:test";
deliveryTest("client distribution respects account ownership and role",()=>{deliveryExpect(mayPublish({id:"a",role:"admin"},"a")).toBe(true);deliveryExpect(mayPublish({id:"a",role:"admin"},"b")).toBe(false);deliveryExpect(mayPublish({id:"a",role:"clerk"},"a")).toBe(false);deliveryExpect(isRecipientRole("agency")).toBe(true);deliveryExpect(isRecipientRole("landlord")).toBe(true);deliveryExpect(isRecipientRole("admin")).toBe(false);});
deliveryTest("recipient filtering and email validation",()=>{const rows=[{id:"a",name:"Agent",companyName:"Example Agency",email:"a@example.com",role:"agency"},{id:"b",name:"Clerk",companyName:null,email:"b@example.com",role:"clerk"}];deliveryExpect(filterRecipients(rows,"example agency").length).toBe(1);deliveryExpect(filterRecipients(rows,"").length).toBe(1);deliveryExpect(recipientEmails("a@example.com; b@example.com, a@example.com")).toEqual(["a@example.com","b@example.com"]);deliveryExpect(recipientEmails("invalid")).toBeNull();});

import {orderedPhotoPipeline} from "../lib/photo-upload";
test("rolling photo pipeline overlaps transfers and registration, preserves order and isolates failures",async()=>{
 let active=0,peak=0;const registered:number[]=[];const started:number[]=[];
 const result=await orderedPhotoPipeline([0,1,2,3,4,5],async n=>{active++;peak=Math.max(peak,active);started.push(n);await new Promise(r=>setTimeout(r,n===0?10:1));active--;if(n===2)throw Error("transfer");return n;},async n=>{registered.push(n);if(n===0)expect(started).toContain(3);if(n===4)throw Error("register");});
 expect(peak).toBeLessThanOrEqual(3);expect(registered).toEqual([0,1,3,4,5]);expect(result.map(r=>r.status)).toEqual(["fulfilled","fulfilled","rejected","fulfilled","rejected","fulfilled"]);
});

import {uploadPhotoVariants} from "../lib/photo-upload";
test("original upload overlaps thumbnail preparation; failure waits for the other transfer before cleanup",async()=>{
 const events:string[]=[];
 let release!:()=>void;
 const uploaded=new Promise<void>(resolve=>{release=resolve;});
 const both=uploadPhotoVariants(async()=>{events.push("original started");await uploaded;events.push("original settled");},async()=>{
  events.push("thumbnail started");throw Error("thumbnail failed");
 }).finally(()=>events.push("cleanup"));
 const rejection=both.then(()=>null,error=>error);
 await Promise.resolve();
 expect(events).toEqual(["original started","thumbnail started"]);
 release();
 expect((await rejection)?.message).toBe("thumbnail failed");
 expect(events).toEqual(["original started","thumbnail started","original settled","cleanup"]);
});
