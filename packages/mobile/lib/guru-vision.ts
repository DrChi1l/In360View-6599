import {requireOptionalNativeModule} from "expo";
import type {VisionLabel} from "./guru-photo-match";
const native=requireOptionalNativeModule<{classify(uri:string):Promise<VisionLabel[]>;compare(uri:string,references:string[]):Promise<number[]>}>("GuruVision");
export const guruVisionAvailable=!!native;
export async function classifyPhoto(uri:string){if(!native)throw Error("On-device Guru recognition is unavailable on this build. Assign photos manually.");return native.classify(uri);}

// This is similarity assistance, not model training. A conservative candidate always needs manual approval.
export async function compareWithConfirmed(uri:string,refs:{uri:string;itemId:string}[]){
 if(!native||!refs.length)return null;
 const distances=await native.compare(uri,refs.map(r=>r.uri));
 const sorted=refs.map((r,i)=>({...r,distance:distances[i]})).filter(r=>Number.isFinite(r.distance)&&r.distance>=0).sort((a,b)=>a.distance-b.distance);
 const best=sorted[0];if(!best||best.distance>.25)return null;
 const other=sorted.find(r=>r.itemId!==best.itemId);
 if(other&&other.distance-best.distance<.10)return null;
 return {itemId:best.itemId};
}
