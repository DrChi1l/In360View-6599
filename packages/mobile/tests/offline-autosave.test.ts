import {expect,test} from "bun:test";
import {createOfflineAutosave} from "../lib/offline-autosave";
test("writes the newest draft after a slow first save",async()=>{
 let done!:()=>void;const block=new Promise<void>(resolve=>{done=resolve;});
 const writes:string[]=[];const a=createOfflineAutosave<string>(async v=>{writes.push(v);if(v==="first")await block;});
 const first=a.queue("first");await Promise.resolve();a.queue("intermediate");const last=a.queue("last");
 expect(writes).toEqual(["first"]);done();await Promise.all([first,last]);expect(writes).toEqual(["first","last"]);expect(a.pending()).toBe(false);
});
test("keeps the latest edit after a write failure",async()=>{
 let available=false;const writes:string[]=[];const a=createOfflineAutosave<string>(async v=>{if(!available)throw Error("disk full");writes.push(v);});
 await expect(a.queue("last")).rejects.toThrow("disk full");expect(a.pending()).toBe(true);
 available=true;await a.flush();expect(writes).toEqual(["last"]);expect(a.pending()).toBe(false);
});
