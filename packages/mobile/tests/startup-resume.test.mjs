import {test} from "node:test";
import assert from "node:assert/strict";
import {launchExitDelay,scheduleLaunchExit,launchForegroundState,launchPrivacyCover,skipTransientSignInState,launchState} from "../lib/startup-readiness.ts";

function fakeClock(){
 let n=0;const timers=new Map();
 return {schedule(fn){timers.set(++n,fn);return n;},cancel(id){timers.delete(id);},
 fire(){const item=timers.entries().next().value;if(item){timers.delete(item[0]);item[1]();}},size:()=>timers.size};
}
test("elapsed mount time does not restart after foregrounding",()=>{
 assert.equal(launchExitDelay(1000,1100,450,false),350);
 assert.equal(launchExitDelay(1000,20000,450,false),0);
 assert.equal(launchExitDelay(1000,1000,450,true),0);
});
test("cover finishes even when native fade never reports completion",()=>{
 const clock=fakeClock();let fades=0,finished=0;
 scheduleLaunchExit({delay:0,fade:true,onFade:()=>{fades++;},onFinish:()=>{finished++;},...clock});
 clock.fire();assert.equal(fades,1);assert.equal(finished,0);
 clock.fire();assert.equal(finished,1);assert.equal(clock.size(),0);
});
test("background during fade cancels stale completion; resume can reveal",()=>{
 const clock=fakeClock();let finished=0;
 const args={delay:0,fade:true,onFade:()=>{},onFinish:()=>{finished++;},...clock};
 const cancel=scheduleLaunchExit(args);clock.fire();cancel();clock.fire();assert.equal(finished,0);
 scheduleLaunchExit(args);clock.fire();clock.fire();assert.equal(finished,1);
});
test("reduced motion reveals without invoking animated fade",()=>{
 const clock=fakeClock();let finished=0;
 scheduleLaunchExit({delay:0,fade:false,onFade:()=>{throw Error("unexpected fade");},onFinish:()=>{finished++;},...clock});
 clock.fire();assert.equal(finished,1);
});
test("brief system UI inactivity can keep warming; genuine background pauses, active resumes",()=>{
 assert.deepEqual(launchForegroundState("active"),{active:true,foregroundWork:true});
 assert.deepEqual(launchForegroundState("inactive"),{active:false,foregroundWork:true});
 assert.deepEqual(launchForegroundState("background"),{active:false,foregroundWork:false});
 assert.deepEqual(launchForegroundState("active"),{active:true,foregroundWork:true});
});
test("stalled initial content always has recovery; ready content wins after returning",()=>{
 const base={navigation:true,language:true,icons:true,destination:"dashboard",overdue:true};
 assert.equal(launchState({...base,screen:undefined}),"recovery");
 assert.equal(launchState({...base,screen:"ready"}),"ready");
});

test("signed-out iOS login survives Face ID inactivity but real background and other screens stay private",()=>{
 assert.equal(launchPrivacyCover("inactive",true,false,"/sign-in"),false);
 assert.equal(launchPrivacyCover("active",true,false,"/sign-in"),false);
 for(const state of ["background",null]) assert.equal(launchPrivacyCover(state,true,false,"/sign-in"),true);
 assert.equal(launchPrivacyCover("inactive",true,true,"/sign-in"),true);
 assert.equal(launchPrivacyCover("inactive",true,true,"/"),true);
 assert.equal(launchPrivacyCover("inactive",true,false,"/offline"),true);
 assert.equal(launchPrivacyCover("inactive",false,false,"/sign-in"),true);
});

test("only visible signed-out iOS sign-in skips transient inactive rerender",()=>{
 assert.equal(skipTransientSignInState("inactive",true,true),true);
 for(const state of ["background","active",null]) assert.equal(skipTransientSignInState(state,true,true),false);
 assert.equal(skipTransientSignInState("inactive",true,false),false);
 assert.equal(skipTransientSignInState("inactive",false,true),false);
});
