import {describe,expect,test} from "bun:test";
import {clerkTeachingCandidate,planClerkFeedback} from "../lib/guru-feedback";

describe("clerk-approved teaching",()=>{
 test("a model suggestion cannot teach itself",()=>{
  expect(clerkTeachingCandidate("bath","bath",false)).toBe(false);
  expect(clerkTeachingCandidate("bath","bath",true)).toBe(false);
  expect(clerkTeachingCandidate("bath","floor",true)).toBe(true);
  expect(clerkTeachingCandidate(undefined,"floor",true)).toBe(true);
  expect(clerkTeachingCandidate("bath",null,true)).toBe(true);
 });
 test("chooses only corrected, supported, unlearned and explicitly assigned photos",()=>{
  const rows=[
   {id:"1",uri:"one",assignment:"floor",teachCandidate:true},
   {id:"2",uri:"two",assignment:"bath",teachCandidate:false},
   {id:"3",uri:"three",suggestedAssignment:"bath",teachCandidate:true},
   {id:"4",uri:"four",assignment:"unknown",teachCandidate:true},
   {id:"5",uri:"five",assignment:"floor",teachCandidate:true,learned:true},
   {id:"6",uri:"six",assignment:null,teachCandidate:true},
   {id:"6",uri:"duplicate",assignment:null,teachCandidate:true},
  ];
  expect(planClerkFeedback(rows,id=>id===null?["overview"]:id==="unknown"?["one","two"]:[id])).toEqual([
   {id:"1",uri:"one",category:"floor"},{id:"6",uri:"six",category:"overview"},
  ]);
 });
 test("keeps teaching batches small",()=>{
  const rows=Array.from({length:15},(_,i)=>({id:String(i),uri:"file"+i,assignment:"room",teachCandidate:true}));
  expect(planClerkFeedback(rows,()=>["room"]).length).toBe(12);
 });
});
