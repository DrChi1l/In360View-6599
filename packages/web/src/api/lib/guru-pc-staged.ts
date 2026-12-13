import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
const max=500_000;
export function stagedPcKey(env=process.env){
 const k=env.IN360VIEW_GURU_PC_STAGED_KEY??"";
 return /^[0-9a-f]{64}$/.test(k)?Buffer.from(k,"hex"):null;
}
export function sealPcPhoto(key:Buffer,photo:string,aad:string){
 if(!photo||photo.length>max)throw Error("Staged photo is too large.");
 const nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,nonce);
 cipher.setAAD(Buffer.from(aad));
 const encrypted=Buffer.concat([cipher.update(photo,"utf8"),cipher.final()]);
 return Buffer.concat([nonce,cipher.getAuthTag(),encrypted]).toString("base64");
}
export function openPcPhoto(key:Buffer,sealed:string,aad:string){
 if(!sealed||sealed.length>670_000)throw Error("Invalid staged payload.");
 const bytes=Buffer.from(sealed,"base64");
 if(bytes.length<29)throw Error("Invalid staged payload.");
 const decipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));
 decipher.setAAD(Buffer.from(aad));decipher.setAuthTag(bytes.subarray(12,28));
 return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString("utf8");
}
export const pcPhotoContext=(owner:string,id:string,room:string)=>JSON.stringify([owner,id,room]);
