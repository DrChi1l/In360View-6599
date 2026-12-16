export const NATIVE_IDLE_MS=300000;
export function idleDue(last:number,now:number){return now<last||now-last>=NATIVE_IDLE_MS;}
export function createIdleWindow(expire:()=>void,now=Date.now){
 let last:number|null=null,timer:ReturnType<typeof setTimeout>|undefined;
 const stop=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;last=null;};
 const due=()=>last!==null&&idleDue(last,now());
 const check=()=>{if(!due())return false;stop();expire();return true;};
 const arm=()=>{if(timer!==undefined)clearTimeout(timer);if(last!==null)timer=setTimeout(()=>{if(!check())arm();},Math.max(0,NATIVE_IDLE_MS-(now()-last)));};
 const start=()=>{last=now();arm();};
 const touch=()=>{if(last===null||check())return false;start();return true;};
 return {start,stop,due,check,touch};
}
const listeners=new Set<()=>void>();
export function onNativeInteraction(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};}
export function recordNativeInteraction(){for(const listener of listeners)listener();}
const resumeChecks=new Set<()=>void>();
export function onNativeResumeCheck(check:()=>void){resumeChecks.add(check);return()=>{resumeChecks.delete(check);};}
export function verifyNativeResume(){for(const check of resumeChecks)check();}
