import { timingSafeEqual } from "node:crypto";
export const guruPcFixture="socket-01";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const token=/^[0-9a-f]{64}$/;
export function guruPcConfig(env=process.env){
 if(env.IN360VIEW_GURU_PC_PILOT!=="true")return null;
 const owner=env.IN360VIEW_GURU_PC_OWNER_ID?.trim()??"",secret=env.IN360VIEW_GURU_PC_SECRET?.trim()??"";
 return uuid.test(owner)&&token.test(secret)?{owner:owner.toLowerCase(),secret}:null;
}
export function guruPcOwner(config:ReturnType<typeof guruPcConfig>,id:string){
 return !!config&&config.owner===id.toLowerCase();
}
export function guruPcWorker(config:ReturnType<typeof guruPcConfig>,authorization:string|null|undefined){
 const provided=authorization?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
 return !!config&&!!provided&&timingSafeEqual(Buffer.from(config.secret,"hex"),Buffer.from(provided,"hex"));
}
