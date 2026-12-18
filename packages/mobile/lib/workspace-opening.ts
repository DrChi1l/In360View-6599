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
 // The authenticated session already provides the owner ID. The normal diary
 // can load in parallel instead of waiting for the account endpoint. Admin
 // booking requests remain gated by verified account role.
 const dashboard=read.dashboard(),properties=read.properties(),diary=read.diary(userId);
 const calendar=read.account().then(async account=>{
  check();
  if(!account||account.id!==userId)throw Error("Workspace changed.");
  await Promise.all([...(account.role==="admin"?[
   read.officeVisits(account.id),read.pendingBookings(account.id),
  ]:[])]);
 });
 await Promise.all([dashboard,properties,diary,calendar]);
 check();
}
export function workspaceOpeningState({entry,warm,routeReady,timedOut,retrying}:{entry:EntryState;warm:LaunchScreenState|undefined;routeReady:boolean;timedOut:boolean;retrying:boolean}):EntryState{
 if(warm==="ready"&&routeReady&&entry==="ready")return "ready";
 if(timedOut||(!retrying&&(warm==="unavailable"||entry==="recovery")))return "recovery";
 return "loading";
}

