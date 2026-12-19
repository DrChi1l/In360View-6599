import {test} from "node:test";
import assert from "node:assert/strict";
import {brandOrbits,orbitOffsets,startOrbitMotion} from "../lib/brand-orbit-motion.ts";
test("three strokes travel independently on original paths and repeat at original periods",()=>{
 assert.deepEqual(orbitOffsets(0),[-0,-0,-0]);
 for(const [i,orbit] of brandOrbits.entries()){
  assert.equal(orbitOffsets(orbit.period/2)[i],-orbit.length/2);
  assert.equal(orbitOffsets(orbit.period)[i],-0);
 }
 assert.notEqual(orbitOffsets(100)[0],orbitOffsets(200)[0]);
});
function fakeClock(){
 let time=0,id=0;const queue=new Map();
 return {now:()=>time,schedule(fn,delay){assert.ok(delay>=32);queue.set(++id,fn);return id;},
 cancel(i){queue.delete(i);},advance(ms){time+=ms;const callbacks=[...queue.values()];queue.clear();callbacks.forEach(fn=>fn());},
 pending:()=>queue.size};
}
test("one clock skips missed frames and stops immediately on cleanup",()=>{
 const clock=fakeClock(),frames=[];
 const cancel=startOrbitMotion(frame=>frames.push(frame),clock);
 assert.equal(clock.pending(),1);
 clock.advance(1000);
 assert.equal(frames.length,2);
 assert.deepEqual(frames[1],orbitOffsets(1000));
 cancel();clock.advance(1000);
 assert.equal(frames.length,2);assert.equal(clock.pending(),0);
});
test("decorative SVG errors never schedule more work or block launch",()=>{
 const clock=fakeClock();
 const cancel=startOrbitMotion(()=>{throw Error("view detached");},clock);
 assert.equal(clock.pending(),0);cancel();
});
