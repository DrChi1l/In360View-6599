import type {LaunchScreenState} from "./startup-readiness";
type EntryState="ready"|"loading"|"recovery";
type Account={id:string;role:string}|null|undefined;
export type WarmupReaders={
 dashboard:()=>Promise<unknown>;
 properties:()=>Promise<unknown>;
 account:()=>Promise<Account>;
 diary:(id:string)=>Promise<unknown>;
 officeVisits:(id:string)=>Promise<unknown>;
 pendingBookings:(id:string)=>Promise<unknown>;
};
export async function loadWorkspaceTabs(read:WarmupReaders,userId:string,isCurrent:()=>boolean){
 const check=()=>{if(!isCurrent())throw Error("Workspace changed.");};
 check();
 const dashboard=read.dashboard(),properties=read.properties();
 const calendar=read.account().then(async account=>{
  check();
  if(!account||account.id!==userId)throw Error("Workspace changed.");
  await Promise.all([read.diary(account.id),...(account.role==="admin"?[
   read.officeVisits(account.id),read.pendingBookings(account.id),
  ]:[])]);
 });
 await Promise.all([dashboard,properties,calendar]);
 check();
}
export function workspaceOpeningState({entry,warm,routeReady,timedOut,retrying}:{entry:EntryState;warm:LaunchScreenState|undefined;routeReady:boolean;timedOut:boolean;retrying:boolean}):EntryState{
 if(warm==="ready"&&routeReady&&entry==="ready")return "ready";
 if(timedOut||(!retrying&&(warm==="unavailable"||entry==="recovery")))return "recovery";
 return "loading";
}
