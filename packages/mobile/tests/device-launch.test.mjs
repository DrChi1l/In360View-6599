import {test} from "node:test";
import assert from "node:assert/strict";
import {createDeviceLaunchGate} from "../lib/device-launch.ts";
const ready={ready:true,active:true,saved:true,manual:false};
test("wait for app launch and foreground, then prompt only once",()=>{
 const gate=createDeviceLaunchGate();
 assert.equal(gate.claim({...ready,ready:false}),false);
 assert.equal(gate.claim({...ready,active:false}),false);
 assert.equal(gate.claim(ready),true);
 assert.equal(gate.claim(ready),false);
});
test("fresh device never auto-prompts after enrolment and idle in the same process",()=>{
 const gate=createDeviceLaunchGate();
 assert.equal(gate.claim({...ready,saved:false}),false);
 assert.equal(gate.claim(ready),false);
});
test("manual sign-in choice suppresses automatic prompt",()=>{
 const gate=createDeviceLaunchGate();
 assert.equal(gate.claim({...ready,manual:true}),false);
 assert.equal(gate.claim(ready),false);
});

test("true background return can re-arm once; an inactive modal or foreground lock cannot",()=>{
 const gate=createDeviceLaunchGate();
 assert.equal(gate.claim(ready),true);
 assert.equal(gate.claim({...ready,active:false}),false);
 assert.equal(gate.claim(ready),false);
 gate.arm();
 assert.equal(gate.claim(ready),true);
 assert.equal(gate.claim(ready),false);
});
