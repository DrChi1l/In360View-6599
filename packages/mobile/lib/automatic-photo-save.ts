export type CameraRollResult="off"|"unavailable"|"permission"|"failed"|"saved";

export function autoSavePreference(value:string|null){return value!=="no";}

export const cameraRollWarning=(result:CameraRollResult)=>
 result==="permission"?"Camera roll copy not saved. Allow Photos access in Settings."
 :result==="failed"?"Camera roll copy not saved. Check available storage and Photos access."
 :result==="unavailable"?"Camera roll copies are unavailable on this device."
 :"";

export async function saveAutomaticCameraCopy(ports:{
 supported:boolean;
 enabled:()=>Promise<boolean>;
 permission:()=>Promise<boolean>;
 write:()=>Promise<boolean>;
 current:()=>boolean;
}):Promise<CameraRollResult>{
 if(!ports.current())return "off";
 if(!ports.supported)return "unavailable";
 try{
  if(!await ports.enabled()||!ports.current())return "off";
  const allowed=await ports.permission();
  if(!ports.current()||!await ports.enabled()||!ports.current())return "off";
  if(!allowed)return "permission";
  return await ports.write()?"saved":"failed";
 }catch{return "failed";}
}
