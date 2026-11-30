import { test } from "node:test";
import assert from "node:assert/strict";
import { runGuru, inferenceMetrics } from "./guru.mjs";
import { MODEL, CONTEXT, draftWarnings } from "./tasks.mjs";
const reply = data => ({ ok: true, json: async () => ({ message: { content: JSON.stringify(data) } }) });
test("rewrite uses fixed loopback endpoint and requires approval", async () => {
  const result = await runGuru("rewrite", "2 mm scratch; appliance not tested", undefined, async (url, options) => {
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    assert.equal(options.redirect, "error");
    const body = JSON.parse(options.body);
    assert.equal(body.model, MODEL);
    assert.equal(body.options.num_ctx, CONTEXT);
    assert.equal(body.options.num_predict,4096);
    assert.equal(body.think,false);
    assert.equal(body.keep_alive,"30m");
    assert.equal(body.messages[1].images, undefined);
    assert.match(body.messages[1].content, /2 mm scratch/);
    return reply({ draft: "2 mm scratch; appliance not tested.", verification: [] });
  });
  assert.equal(result.requiresClerkApproval, true);
});
test("vision attaches only supplied image", async () => {
  const image = Buffer.from([255,216,255,0,1,2,3,4]);
  await runGuru("vision", "Worktop", image, async (_, options) => {
    assert.deepEqual(JSON.parse(options.body).messages[1].images, [image.toString("base64")]);
    return reply({ draft: "Possible surface mark.", verification: ["Confirm mark in person."] });
  });
});
test("invalid image and malformed model output fail closed", async () => {
  await assert.rejects(runGuru("vision", "Door", Buffer.alloc(10), async () => { throw Error("Unexpected request"); }), /JPEG/);
  await assert.rejects(runGuru("rewrite", "notes", undefined, async () => reply({ draft: "", verification: [] })), /Invalid model/);
});

const photo=Buffer.from([255,216,255,0,1,2,3,4]);
test("all five specialist modes retain mandatory review and correct image counts",async()=>{
 for(const [mode,images,count] of [["description",photo,1],["comments",photo,1],["rewrite",undefined,0],["review",undefined,0],["compare",[photo,Buffer.from([255,216,255,0,4,3,2,1])],2]]){
  const result=await runGuru(mode,"Kitchen sink",images,async(_,options)=>{
   const body=JSON.parse(options.body);
   assert.equal(body.think,false);assert.equal(body.messages[1].images?.length??0,count);
   if(mode==="compare")assert.match(body.messages[0].content,/image 1 \(check-in\) and image 2 \(check-out\)/);
   return reply({draft:"Visible surface marks.",verification:[]});
  });
  assert.equal(result.requiresClerkApproval,true);
 }
});
test("rejects incomplete pair and flags unsupported claims",async()=>{
 await assert.rejects(runGuru("compare","Sink",photo,async()=>{throw Error("Must not call model");}),/2 photo/);
 assert.ok(draftWarnings("description","Structurally sound, fully functional","Sink").length);
 assert.ok(draftWarnings("comments","60 cm granite worktop","Worktop").length);
 assert.ok(draftWarnings("rewrite","Scratch on wall","2 mm scratch; not tested").length);
});

test("diagnostic distinguishes connection, context, and invalid structured response without leaking evidence",async()=>{
 await assert.rejects(runGuru("rewrite","synthetic notes",undefined,async()=>{throw Error("private detail");}),/Could not connect to Ollama/);
 await assert.rejects(runGuru("rewrite","synthetic notes",undefined,async()=>({ok:false,status:400,json:async()=>({error:"request exceeds context size: private detail"})})),/context limit exceeded/);
 await assert.rejects(runGuru("rewrite","synthetic notes",undefined,async()=>({ok:true,json:async()=>({message:{content:"not json"}})})),/structured JSON/);
});

test("truncated structured output fails closed with token diagnostic",async()=>{
 await assert.rejects(runGuru("rewrite","Synthetic mark",undefined,async()=>({ok:true,json:async()=>({done_reason:"length",eval_count:4096,message:{content:'{"draft":"unfinished'}})})),/output allowance 4096 tokens; generated 4096/);
});

test("performance metrics convert nanoseconds without exposing model text",()=>{
 const m=inferenceMetrics({total_duration:28740000000,load_duration:8030000000,prompt_eval_count:4220,eval_count:345,eval_duration:13554070000,message:{content:"private"}},29000);
 assert.equal(m.elapsedMs,29000);assert.equal(m.totalMs,28740);assert.equal(m.promptTokens,4220);assert.equal(m.tokensPerSecond,25.5);assert.equal(m.promptMs,null);assert.equal(m.message,undefined);
});
