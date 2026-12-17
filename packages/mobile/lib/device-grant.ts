export const DEVICE_GRANT_LIMIT=30*24*60*60*1000;
const LEGACY_LIMIT=7*24*60*60*1000;
export type DeviceGrant={userId:string;refreshToken:string;issuedAt:number;until:number};
export function createDeviceGrant(userId:string,refreshToken:string,now=Date.now()):DeviceGrant{
 return {userId,refreshToken,issuedAt:now,until:now+DEVICE_GRANT_LIMIT};
}
export function parseDeviceGrant(raw:string|null,now=Date.now()):DeviceGrant|null{
 if(!raw)return null;
 try{
  const g=JSON.parse(raw);
  // Previously enrolled devices retain their original seven-day deadline.
  const legacy=g?.issuedAt===undefined;
  const issuedAt=legacy?g?.until-LEGACY_LIMIT:g?.issuedAt;
  const limit=legacy?LEGACY_LIMIT:DEVICE_GRANT_LIMIT;
  return typeof g?.userId==="string"&&g.userId.length>0&&typeof g.refreshToken==="string"&&g.refreshToken.length>0&&Number.isFinite(issuedAt)&&Number.isFinite(g.until)&&issuedAt<=now&&g.until>now&&g.until-issuedAt<=limit
   ?{userId:g.userId,refreshToken:g.refreshToken,issuedAt,until:g.until}:null;
 }catch{return null;}
}
export function rotateDeviceGrant(g:DeviceGrant,userId:string,refreshToken:string|undefined,now=Date.now()):DeviceGrant|null{
 return refreshToken&&g.userId===userId&&g.issuedAt<=now&&g.until>now?{...g,refreshToken}:null;
}
