import { createHash,randomBytes } from "node:crypto";
export const guruPcFixture="socket-01";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function guruPcConfig(env=process.env){
 if(env.IN360VIEW_GURU_PC_PILOT!=="true")return null;
 const owner=env.IN360VIEW_GURU_PC_OWNER_ID?.trim()??"";
 return uuid.test(owner)?{owner:owner.toLowerCase()}:null;
}
export function guruPcOwner(config:ReturnType<typeof guruPcConfig>,id:string){
 return !!config&&config.owner===id.toLowerCase();
}
export function newGuruPcPairingCode(){return randomBytes(32).toString("hex");}
export function guruPcWorkerDigest(auth:string|null|undefined){
 const token=auth?.match(/^Bearer ([0-9a-f]{64})(?![\s\S])/)?.[1];
 return token?createHash("sha256").update("in360view-guru-pc-v1:"+token).digest("hex"):null;
}
