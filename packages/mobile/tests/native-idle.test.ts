import {afterEach,expect,test} from "bun:test";
import {createIdleWindow,idleDue,NATIVE_IDLE_MS,onNativeInteraction,recordNativeInteraction} from "../lib/native-idle";
const cleanups:Array<()=>void>=[];
afterEach(()=>{for(const clean of cleanups.splice(0))clean();});
test("five minutes exactly expires; backwards clock cannot lengthen access",()=>{
 expect(idleDue(100,100+NATIVE_IDLE_MS-1)).toBe(false);
 expect(idleDue(100,100+NATIVE_IDLE_MS)).toBe(true);
 expect(idleDue(100,99)).toBe(true);
});
test("real activity moves deadline; resume checks cannot resurrect it",()=>{
 let now=100,expired=0;
 const gate=createIdleWindow(()=>expired++,()=>now);cleanups.push(gate.stop,onNativeInteraction(gate.touch));
 gate.start();now+=NATIVE_IDLE_MS-1;expect(gate.check()).toBe(false);
 recordNativeInteraction();now+=NATIVE_IDLE_MS-1;expect(gate.check()).toBe(false);
 now++;expect(gate.due()).toBe(true);expect(gate.touch()).toBe(false);
 expect(expired).toBe(1);recordNativeInteraction();expect(gate.check()).toBe(false);
 gate.start();expect(gate.due()).toBe(false);
});
test("offline vault and online session have independent deadlines",()=>{
 let now=100,expired=0;
 const network=createIdleWindow(()=>expired+=1,()=>now);
 const vault=createIdleWindow(()=>expired+=10,()=>now);
 cleanups.push(network.stop,vault.stop);
 network.start();now+=60000;vault.start();now=100+NATIVE_IDLE_MS;
 expect(network.check()).toBe(true);expect(vault.check()).toBe(false);expect(expired).toBe(1);
 now+=60000;expect(vault.check()).toBe(true);expect(expired).toBe(11);
});
