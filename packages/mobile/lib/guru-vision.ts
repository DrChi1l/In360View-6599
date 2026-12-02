import {requireOptionalNativeModule} from "expo";
import type {VisionLabel,LibraryHit} from "./guru-photo-match";
export type ReferenceStats={references:number;categories:number;validation:number;correct:number;accepted:number;acceptedCorrect:number;learned:number;autoEligible:boolean};
const native=requireOptionalNativeModule<{classify(uri:string):Promise<VisionLabel[]>;compare(uri:string,references:string[]):Promise<number[]>;importReferencePack(uri:string,scope:string):Promise<ReferenceStats>;referenceStatus(scope:string):Promise<ReferenceStats>;rankReferences(uri:string,scope:string):Promise<LibraryHit[]>;learnReference(uri:string,category:string,scope:string):Promise<ReferenceStats>;clearReferences(scope:string):Promise<void>}>("GuruVision");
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

function requireReferenceEngine(){if(!native)throw Error("The visual reference engine is not available on this device.");return native;}
export const referenceStatus=(scope:string)=>requireReferenceEngine().referenceStatus(scope);
export const importReferencePack=(uri:string,scope:string)=>requireReferenceEngine().importReferencePack(uri,scope);
export const rankReferences=(uri:string,scope:string)=>requireReferenceEngine().rankReferences(uri,scope);
export const learnReference=(uri:string,category:string,scope:string)=>requireReferenceEngine().learnReference(uri,category,scope);
export const clearReferences=(scope:string)=>requireReferenceEngine().clearReferences(scope);
