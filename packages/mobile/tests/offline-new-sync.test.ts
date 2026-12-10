import {expect,test} from "bun:test";
import {syncNewInspection} from "../lib/offline-new-sync";
test("does not finish while photos are missing and retries the same staged draft",async()=>{
 const events:string[]=[];const drafts=new Set<string>();let remaining=1;
 const attempt=()=>syncNewInspection({
  persist:async()=>{events.push("saved locally");},
  createOnlineDraft:async()=>{drafts.add("same-report");events.push("draft");},
  uploadPhotos:async()=>{events.push("photos");return {remaining,reason:"offline"};},
  finishOnlineReport:async()=>{events.push("finish");return {completed:true};},
  recordSynced:async()=>{events.push("confirmed");}
 });
 await expect(attempt()).rejects.toThrow("photos still waiting");expect(events).toEqual(["saved locally","draft","photos"]);
 remaining=0;await attempt();expect(drafts.size).toBe(1);expect(events.slice(-2)).toEqual(["finish","confirmed"]);
});
test("a storage failure stops sync before the first server call",async()=>{
 let networkReached=false;
 await expect(syncNewInspection({
  persist:async()=>{throw Error("disk full");},
  createOnlineDraft:async()=>{networkReached=true;},
  uploadPhotos:async()=>({remaining:0,reason:""}),
  finishOnlineReport:async()=>({completed:true}),
  recordSynced:async()=>{}
 })).rejects.toThrow("disk full");
 expect(networkReached).toBe(false);
});
