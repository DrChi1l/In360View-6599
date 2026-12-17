const ENROLMENT_LIMIT=7*24*60*60*1000;
export type DeviceGrant={userId:string;refreshToken:string;until:number};
export function createDeviceGrant(userId:string,refreshToken:string,now=Date.now()):DeviceGrant {
 return {userId,refreshToken,until:now+ENROLMENT_LIMIT};
}
export function parseDeviceGrant(raw:string|null,now=Date.now()):DeviceGrant|null{
 if(!raw)return null;
 try{
  const g=JSON.parse(raw);
  return typeof g?.userId==="string"&&g.userId.length>0&&typeof g.refreshToken==="string"&&g.refreshToken.length>0&&Number.isFinite(g.until)&&g.until>now&&g.until<=now+ENROLMENT_LIMIT
   ?{userId:g.userId,refreshToken:g.refreshToken,until:g.until}:null;
 }catch{return null;}
}
export function rotateDeviceGrant(g:DeviceGrant,userId:string,refreshToken:string|undefined,now=Date.now()):DeviceGrant|null{
 return refreshToken&&g.userId===userId&&g.until>now?{...g,refreshToken}:null;
}
