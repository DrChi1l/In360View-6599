import {describe,expect,test} from "bun:test";
import {loadWorkspaceTabs,workspaceOpeningState,type WarmupReaders} from "../lib/workspace-opening";
const base={entry:"ready",warm:undefined,routeReady:true,timedOut:false,retrying:false} as const;
const deferred=<T>()=>{let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>resolve=r);return {promise,resolve};};
describe("workspace opening",()=>{
 test("brand stays visible until all the main data and the destination are ready",()=>{
  expect(workspaceOpeningState(base)).toBe("loading");
  expect(workspaceOpeningState({...base,warm:"ready",routeReady:false})).toBe("loading");
  expect(workspaceOpeningState({...base,warm:"ready",entry:"loading"})).toBe("loading");
  expect(workspaceOpeningState({...base,warm:"ready"})).toBe("ready");
 });
 test("offers recovery on error or timeout, and retry can finish normally",()=>{
  expect(workspaceOpeningState({...base,warm:"unavailable"})).toBe("recovery");
  expect(workspaceOpeningState({...base,timedOut:true})).toBe("recovery");
  expect(workspaceOpeningState({...base,warm:"unavailable",retrying:true})).toBe("loading");
  expect(workspaceOpeningState({...base,warm:"ready",timedOut:true})).toBe("ready");
 });
 test("admin opening starts normal diary in parallel, waits for role before admin-only sources",async()=>{
  const calls:string[]=[],account=deferred<{id:string;role:string}>(),bookings=deferred<void>();
  const readers:WarmupReaders={dashboard:async()=>{calls.push("dashboard");},properties:async()=>{calls.push("properties");},account:()=>{calls.push("account");return account.promise;},diary:async()=>{calls.push("diary");},officeVisits:async()=>{calls.push("visits");},pendingBookings:()=>{calls.push("bookings");return bookings.promise;}};
  let done=false;const result=loadWorkspaceTabs(readers,"owner",()=>true).then(()=>done=true);
  expect(calls).toEqual(["dashboard","properties","diary","account"]);account.resolve({id:"owner",role:"admin"});await Promise.resolve();
  expect(calls).toEqual(["dashboard","properties","diary","account","visits","bookings"]);expect(done).toBe(false);
  bookings.resolve();await result;expect(done).toBe(true);
 });
 test("clerks and agencies do not call admin booking endpoints",async()=>{
  const calls:string[]=[];
  const read:WarmupReaders={dashboard:async()=>{},properties:async()=>{},account:async()=>({id:"clerk",role:"clerk"}),diary:async id=>{calls.push(id);},officeVisits:async()=>{throw Error("Forbidden");},pendingBookings:async()=>{throw Error("Forbidden");}};
  await loadWorkspaceTabs(read,"clerk",()=>true);expect(calls).toEqual(["clerk"]);
 });
 test("expired or mismatched session cannot start role-gated admin requests",async()=>{
  let valid=true,adminCalls=0;const account=deferred<{id:string;role:string}>();
  const read:WarmupReaders={dashboard:async()=>{},properties:async()=>{},account:()=>account.promise,diary:async()=>{},officeVisits:async()=>{adminCalls++;},pendingBookings:async()=>{adminCalls++;}};
  const task=loadWorkspaceTabs(read,"owner",()=>valid);
  valid=false;account.resolve({id:"owner",role:"admin"});await expect(task).rejects.toThrow("Workspace changed");expect(adminCalls).toBe(0);
  valid=true;await expect(loadWorkspaceTabs({...read,account:async()=>({id:"other",role:"admin"})},"owner",()=>true)).rejects.toThrow("Workspace changed");
  expect(adminCalls).toBe(0);
 });
 test("normal diary starts immediately even while account is pending; all core tabs still gate readiness",async()=>{
  const a=deferred<{id:string;role:string}>(),d=deferred<void>(); let diaryStarted=false,ready=false;
  const read:WarmupReaders={dashboard:async()=>{},properties:async()=>{},account:()=>a.promise,diary:()=>{diaryStarted=true;return d.promise;},officeVisits:async()=>{},pendingBookings:async()=>{}};
  const pending=loadWorkspaceTabs(read,"clerk",()=>true).then(()=>{ready=true;});
  expect(diaryStarted).toBe(true);expect(ready).toBe(false);a.resolve({id:"clerk",role:"clerk"});await Promise.resolve();expect(ready).toBe(false);d.resolve();await pending;expect(ready).toBe(true);
 });
 test("failed request rejects instead of appearing complete",async()=>{
  const read:WarmupReaders={dashboard:async()=>{},properties:async()=>{throw Error("Network");},account:async()=>({id:"owner",role:"clerk"}),diary:async()=>{},officeVisits:async()=>{},pendingBookings:async()=>{}};
  await expect(loadWorkspaceTabs(read,"owner",()=>true)).rejects.toThrow("Network");
 });
});

