// One automatic system authentication prompt per cold launch or true background
// return to a locked workspace. Cancellation, Face ID's inactive state and idle
// locks in the foreground cannot trigger repeated prompts.
export function createDeviceLaunchGate(){
 let consumed=false;
 return {
  arm(){consumed=false;},
  claim(input:{ready:boolean;active:boolean;saved:boolean;manual:boolean}){
   if(consumed||!input.ready||!input.active)return false;
   consumed=true;
   return input.saved&&!input.manual;
  }
 };
}
const gate=createDeviceLaunchGate();
export const claimInitialDeviceUnlock=gate.claim;
export const armDeviceUnlockOnReturn=gate.arm;
