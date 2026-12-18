export type LaunchDestination="sign-in"|"dashboard"|"offline"|"link";
export type LaunchScreenState="ready"|"unavailable";
export function launchDestination(path:string,hasSession:boolean):LaunchDestination{
 if(path==="/offline")return "offline";
 if(path==="/sign-in"||(!hasSession&&path==="/"))return "sign-in";
 if(path==="/")return "dashboard";
 return "link";
}
export function launchState({navigation,language,icons,destination,screen,overdue}:{navigation:boolean;language:boolean;icons:boolean;destination:LaunchDestination;screen:LaunchScreenState|undefined;overdue:boolean}){
 if(navigation&&language&&icons&&(destination==="link"||screen==="ready"))return "ready";
 if(overdue||(navigation&&destination==="dashboard"&&screen==="unavailable"))return "recovery";
 return "loading";
}


// Measured from mount, rather than the first animation/layout callback.
export function launchExitDelay(started:number,now:number,minimumMs:number,reduced:boolean){
 return reduced?0:Math.max(0,minimumMs-Math.max(0,now-started));
}

// Completion must not depend on a native animation callback: iOS can suspend
// or interrupt the animation. The caller cancels both timers on inactivity.
export function scheduleLaunchExit({delay,fade,onFinish,onFade,schedule=setTimeout,cancel=clearTimeout}:{delay:number;fade:boolean;onFinish:()=>void;onFade:()=>void;schedule?:typeof setTimeout;cancel?:typeof clearTimeout}){
 let finish:ReturnType<typeof setTimeout>|undefined;
 const start=schedule(()=>{
  if(!fade){onFinish();return;}
  finish=schedule(onFinish,200);
  onFade();
 },delay);
 return()=>{cancel(start);if(finish!==undefined)cancel(finish);};
}

export function launchForegroundState(state:string|null){
 return {active:state==="active",foregroundWork:state!=="background"};
}
