import {test} from "node:test";
import assert from "node:assert/strict";
import {runGuruPcOnce} from "./Guru-Pc-Worker.mjs";

const secret="a".repeat(64),id="0c47e2b8-4f99-4e07-841f-b3ebc4a30831",lease="3cee3e59-7d35-472e-9bf1-8ae4145677da";
test("chat uses a local text model, and sends only the answer back",async()=>{
 const q="How do I finish an offline report?";
 const seen=[];
 const outcome=await runGuruPcOnce(secret,async (url,opts)=>{
  seen.push(url);
  const body=JSON.parse(opts.body);
  assert.equal(opts.redirect,"error");
  if(url.endsWith("/claim")){
   assert.equal(opts.headers["X-In360View-Guru-Chat"],"text-v1");
   assert.deepEqual(body,{});
   return Response.json({job:{id,lease,fixture:"chat-01",question:q}});
  }
  if(url==="http://127.0.0.1:11434/api/chat"){
   assert.equal(body.model,"guru:latest");
   assert.equal(body.messages.at(-1).content,q);
   assert.equal(opts.headers.Authorization,undefined);
   assert.equal(body.tools,undefined);
   assert.equal(body.messages.some(m=>m.images),false);
   return Response.json({message:{content:"Finish on your phone, then sync when you reconnect."}});
  }
  assert.deepEqual(body,{id,lease,mode:"chat",ok:true,answer:"Finish on your phone, then sync when you reconnect."});
  return Response.json({ok:true});
 });
 assert.equal(outcome,"complete");assert.equal(seen.length,3);
});
test("staged sorting still uses the vision model",async()=>{
 const result=await runGuruPcOnce(secret,async (url,opts)=>{
  const b=JSON.parse(opts.body);
  if(url.endsWith("/claim"))return Response.json({job:{id,lease,fixture:"staged-01",room:"Kitchen",image:"/9j/AAAA"}});
  if(url==="http://127.0.0.1:11434/api/chat"){
   assert.equal(b.model,"guru-sort-v2:latest");assert(b.messages[0].images);
   return Response.json({message:{content:'{"item":"Tap"}'}});
  }
  assert.deepEqual(b,{id,lease,ok:true,suggestion:"Tap"});
  return Response.json({ok:true});
 });
 assert.equal(result,"complete");
});
