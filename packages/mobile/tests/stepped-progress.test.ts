import {strict as assert} from "node:assert";
import {test} from "node:test";
import {nextProgressPercent,progressTarget} from "../lib/stepped-progress";

test("a batched update shows every percent and never overshoots saved photos",()=>{
 const seen:number[]=[];
 let display=0;
 const batches=[1,3,4,5];
 for(const saved of batches){
  const target=progressTarget(saved,5);
  while(display<target){display=nextProgressPercent(display,target,false);seen.push(display);}
  assert.equal(display,target);
 }
 assert.deepEqual(seen,Array.from({length:100},(_,i)=>i+1));
});
test("never treats an incomplete or invalid batch as finished",()=>{
 assert.equal(progressTarget(79,80),98);
 assert.equal(progressTarget(1,0),0);
 assert.equal(progressTarget(NaN,4),0);
 assert.equal(progressTarget(-2,3),0);
 assert.equal(progressTarget(3,3),100);
});
test("a retry or increased motion preference can snap immediately",()=>{
 assert.equal(nextProgressPercent(42,0,false),0);
 assert.equal(nextProgressPercent(3,75,true),75);
 assert.equal(nextProgressPercent(33,33,false),33);
});
