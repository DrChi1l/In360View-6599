import {createHash} from "node:crypto";

export const REVIEW_PREVIEW_MAX_AGE_MS=15*60_000;
export type ReviewPreviewEntry={key:string;galleryId:string|null};

/** Include render inputs (including signed review, decisions and logo bytes), not just a report ID. */
export function reviewPreviewFingerprint(data:unknown, rendererRevision:string){
 return createHash("sha256").update(JSON.stringify([rendererRevision,data])).digest("hex");
}

export function completeReviewPreview(e:{missingPhotos:number;thumbnailFallbacks:number;missingSignatures:number},roles:readonly string[]){
 return e.missingPhotos===0&&e.thumbnailFallbacks===0&&e.missingSignatures===0&&roles.includes("clerk")&&roles.includes("tenant");
}

export function parseReviewPreviewEntry(value:string|null, keyPrefix:string):ReviewPreviewEntry|null{
 try{
  const entry=JSON.parse(value??"null");
  if(!entry||typeof entry.key!=="string"||!entry.key.startsWith(keyPrefix))return null;
  if(!/^pdf_[0-9a-z]{20,40}\.pdf$/i.test(entry.key.slice(keyPrefix.length)))return null;
  if(entry.galleryId!==null&&(typeof entry.galleryId!=="string"||!(/^[a-f0-9]{64}$/).test(entry.galleryId)))return null;
  return {key:entry.key,galleryId:entry.galleryId};
 }catch{return null;}
}

export async function usableReviewPreview(entry:ReviewPreviewEntry|null,head:(key:string)=>Promise<number|null>,galleryIsActive:(id:string)=>Promise<boolean>){
 if(!entry)return null;
 try{
  const [size,active]=await Promise.all([head(entry.key),entry.galleryId?galleryIsActive(entry.galleryId):true]);
  return active&&typeof size==="number"&&Number.isSafeInteger(size)&&size>0?entry.key:null;
 }catch{return null;}
}

/** Coalesce simultaneous requests within an instance without sharing browser URLs. */
export function reviewPreviewSingleFlight<T>(capacity=12){
 const active=new Map<string,Promise<T>>();
 return (key:string,run:()=>Promise<T>)=>{
  const pending=active.get(key);
  if(pending)return pending;
  if(active.size>=capacity)return run();
  const task=Promise.resolve().then(run);
  active.set(key,task);
  const release=()=>{if(active.get(key)===task)active.delete(key);};
  void task.then(release,release);
  return task;
 };
}
