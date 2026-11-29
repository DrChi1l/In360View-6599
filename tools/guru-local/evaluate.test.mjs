import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateGuru } from "./evaluate.mjs";
import { cases } from "./evaluation-cases.mjs";
test("synthetic suite covers thirty unique cases", () => {
  assert.equal(cases.length,30);
  assert.equal(new Set(cases.map(c=>c.id)).size,30);
});
test("evaluation counts successes and failures without inventing accuracy",async()=>{
 const selected=cases.slice(0,2);
 const result=await evaluateGuru({selected,infer:async(_,input)=>{
   if(input===selected[1].input) throw Error("offline");
   return {draft:input,verification:[],requiresClerkApproval:true};
 }});
 assert.equal(result.completed,1);assert.equal(result.failed,1);assert.equal(result.accuracy,null);
 assert.equal(result.results[0].reviewOutcome,"unreviewed");assert.equal(result.results[1].result,null);
});
