import {copyReportPhotoToGallery} from "./report-gallery";
import * as Crypto from "expo-crypto";
import { File, Paths } from "expo-file-system";
import { fetch as nativeFetch } from "expo/fetch";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { client } from "./api";
import type {LocalDraft,Vault} from "./offline";
import { accessToken, sessionUserId } from "./session";
import { ITEM_PHOTO_LIMIT, planOfflinePhotoSync, preparePhotoReceipt, registerThenRemove, type PhotoTarget } from "./offline-photo-plan";
import { photoStorageLevel } from "./photo-storage-budget";
import { orderedPhotoPipeline, uploadWithRetry } from "./photo-upload";

type Receipt={storageKey:string;thumbKey:string};
export type OfflinePhoto=PhotoTarget & {id:string;reportId:string;width:number;height:number;caption:string;capturedAt:number;storageKey:string|null;thumbKey:string|null;synced:number};
const PHOTO_BYTES=3*1024*1024, THUMB_BYTES=300*1024, VAULT_BYTES=250*1024*1024;
const FIELDS="id,reportId,roomId,itemId,width,height,caption,capturedAt,storageKey,thumbKey,synced";

export function listOfflinePhotos(v:Vault,reportId:string){
 return v.db.getAllAsync<OfflinePhoto>("SELECT "+FIELDS+" FROM offline_photos WHERE owner=? AND reportId=? ORDER BY capturedAt,rowid",v.owner,reportId);
}
export async function countOfflinePhotos(v:Vault){
 const rows=await v.db.getAllAsync<{reportId:string;total:number}>("SELECT reportId,count(*) AS total FROM offline_photos WHERE owner=? AND synced=0 GROUP BY reportId",v.owner);
 return Object.fromEntries(rows.map(r=>[r.reportId,r.total]));
}
function allowedTarget(draft:LocalDraft,target:PhotoTarget){
 const room=draft.rooms.find(r=>r.id===target.roomId);
 return (!target.roomId||!!room)&&(!target.itemId||!!room?.items.some(i=>i.id===target.itemId));
}
function removeTemp(uri:string|undefined,source:string){
 if(uri&&uri!==source)try{new File(uri).delete();}catch{/* Native cache is also evictable. */}
}
export async function queueOfflinePhoto(v:Vault,draft:LocalDraft,target:PhotoTarget,source:{uri:string;width?:number;owned?:boolean},caption:string,clientId="offline-"+Crypto.randomUUID()){
 let full:Awaited<ReturnType<typeof manipulateAsync>>|undefined, thumb:Awaited<ReturnType<typeof manipulateAsync>>|undefined;
 try{
  const previous=await v.db.getFirstAsync("SELECT id FROM offline_photos WHERE owner=? AND reportId=? AND id=?",v.owner,draft.id,clientId);
  if(previous)return "off";
  if(!allowedTarget(draft,target))throw Error("Select a room or item from this downloaded report.");
  full=await manipulateAsync(source.uri,[{resize:{width:Math.min(source.width||1600,1600)}}],{compress:.82,format:SaveFormat.JPEG});
  thumb=await manipulateAsync(full.uri,[{resize:{width:Math.min(full.width,400)}}],{compress:.70,format:SaveFormat.JPEG});
  const [image,thumbnail]=await Promise.all([new File(full.uri).bytes(),new File(thumb.uri).bytes()]);
  if(!image.byteLength||!thumbnail.byteLength||image.byteLength>PHOTO_BYTES||thumbnail.byteLength>THUMB_BYTES)throw Error("This image is too large to save offline. Try photographing the item again.");
  const prior=target.itemId?draft.photoCounts?.[target.itemId]??0:0;
  const size=image.byteLength+thumbnail.byteLength;
  let available:number|undefined;
  try{available=Paths.availableDiskSpace;}catch{/* Storage information is not available on every platform. */}
  if(photoStorageLevel(available,size)==="critical")throw Error("Not enough space to save the photo. Free up space and try again.");
  // One statement on the keyed SQLCipher connection: the rows and their limits
  // are evaluated atomically without opening a second, unkeyed connection.
  const saved=await v.db.runAsync(`INSERT INTO offline_photos(id,owner,reportId,roomId,itemId,width,height,caption,capturedAt,byteSize,image,thumbnail)
   SELECT ?,?,?,?,?,?,?,?,?,?,?,?
   WHERE EXISTS(SELECT 1 FROM drafts WHERE id=? AND owner=?)
   AND ((SELECT coalesce(sum(byteSize),0) FROM offline_photos WHERE owner=? AND synced=0)+?)<=?
   AND (? IS NULL OR ((SELECT count(*) FROM offline_photos WHERE owner=? AND reportId=? AND itemId=? AND id NOT IN (SELECT value FROM json_each(?)))+?)<?)`,
   clientId,v.owner,draft.id,target.roomId,target.itemId,full.width,full.height,caption.slice(0,300),Date.now(),size,image,thumbnail,
   draft.id,v.owner,v.owner,size,VAULT_BYTES,target.itemId,v.owner,draft.id,target.itemId,JSON.stringify(draft.uploadedPhotoIds??[]),prior,ITEM_PHOTO_LIMIT);
  if(saved.changes!==1)throw Error(`Photo not saved. Check the downloaded report, the ${ITEM_PHOTO_LIMIT}-photo item limit and available offline storage.`);
  return await copyReportPhotoToGallery(v.owner,draft.id,clientId,full.uri);
 }finally{
  removeTemp(thumb?.uri,source.uri);removeTemp(full?.uri,source.uri);
  if(source.owned)try{new File(source.uri).delete();}catch{/* Never delete the original from the photo library. */}
 }
}
/** Move pending evidence instead of copying or recompressing it. */
export async function movePendingOfflinePhoto(v:Vault,draft:LocalDraft,id:string,target:PhotoTarget){
 if(draft.ready||draft.syncStarted||draft.synced||!allowedTarget(draft,target)||draft.uploadedPhotoIds?.includes(id))
  throw Error("This photo cannot be moved. Reopen the editable draft.");
 const prior=target.itemId?draft.photoCounts?.[target.itemId]??0:0;
 const moved=await v.db.runAsync(`UPDATE offline_photos SET roomId=?, itemId=?
  WHERE owner=? AND reportId=? AND id=? AND synced=0 AND storageKey IS NULL AND thumbKey IS NULL
  AND (? IS NULL OR ((SELECT count(*) FROM offline_photos
   WHERE owner=? AND reportId=? AND itemId=? AND id<>? AND id NOT IN (SELECT value FROM json_each(?)))+?)<?)`,
  target.roomId,target.itemId,v.owner,draft.id,id,
  target.itemId,v.owner,draft.id,target.itemId,id,JSON.stringify(draft.uploadedPhotoIds??[]),prior,ITEM_PHOTO_LIMIT);
 if(moved.changes!==1)throw Error(`Photo not moved. Check the destination and the ${ITEM_PHOTO_LIMIT}-photo item limit.`);
}
export async function offlinePhotoPreview(v:Vault,reportId:string,id:string){
 const row=await v.db.getFirstAsync<{thumbnail:Uint8Array}>(
  "SELECT thumbnail FROM offline_photos WHERE owner=? AND reportId=? AND id=?",v.owner,reportId,id);
 if(!row)throw Error("That photo is no longer in the offline queue.");
 let bytes="";
 for(let i=0;i<row.thumbnail.length;i+=8192)bytes+=String.fromCharCode(...row.thumbnail.subarray(i,i+8192));
 return "data:image/jpeg;base64,"+btoa(bytes);
}
export async function clearSyncedPhotoCopies(v:Vault,reportId:string){
 await v.db.runAsync("DELETE FROM offline_photos WHERE owner=? AND reportId=? AND synced=1",v.owner,reportId);
}
export async function removeOfflinePhoto(v:Vault,reportId:string,id:string){
 await v.db.runAsync("DELETE FROM offline_photos WHERE owner=? AND reportId=? AND id=?",v.owner,reportId,id);
}
function assertSameSession(v:Vault){
 if(!accessToken()||sessionUserId()!==v.owner)throw Error("Reconnect and sign in to the account that downloaded this report.");
}
async function put(url:string,bytes:Uint8Array<ArrayBuffer>,guard:()=>void){
 await uploadWithRetry(async()=>{
  guard();
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),90_000);
  try{return await nativeFetch(url,{method:"PUT",headers:{"Content-Type":"image/jpeg"},body:bytes,signal:controller.signal});}
  finally{clearTimeout(timer);}
 });
}

// Invoke only from the explicit Sync photos button. Opening the vault, restoring a
// network connection or re-authenticating must not call this.
export async function syncOfflinePhotos(v:Vault,reportId:string,onProgress:(done:number,total:number)=>void){
 const guard=()=>assertSameSession(v);
 guard();
 const me=await client.account.me();
 guard();
 if(!me||me.id!==v.owner||me.disabled||!["clerk","admin"].includes(me.role))throw Error("This account is not allowed to sync these photos.");
 const queued=(await listOfflinePhotos(v,reportId)).filter(p=>!p.synced);
 onProgress(0,queued.length);
 if(!queued.length)return {synced:0,remaining:0,reason:""};
 guard();
 const current=await client.photos.offlineState({reportId});
 guard();
 const plan=planOfflinePhotoSync(queued,current);
 let synced=0,failed=0;
 const finish=async(p:OfflinePhoto)=>{
  guard();
  await v.db.runAsync("UPDATE offline_photos SET synced=1 WHERE owner=? AND reportId=? AND id=?",v.owner,p.reportId,p.id);
  onProgress(++synced,queued.length);
 };
 for(const p of plan.alreadySaved)await finish(p);
 for(let offset=0;offset<plan.ready.length;offset+=20){
  guard();
  const batch=plan.ready.slice(offset,offset+20);
  const toUpload=batch.filter(p=>!p.storageKey||!p.thumbKey);
  const destinations=toUpload.length?await client.photos.presign({reportId,count:toUpload.length,contentType:"image/jpeg"}):[];
  guard();
  const map=new Map(toUpload.map((p,i)=>[p.id,destinations[i]]));
  const results=await orderedPhotoPipeline(batch,async p=>{
   guard();
   return preparePhotoReceipt<Receipt>(p.storageKey&&p.thumbKey?{storageKey:p.storageKey,thumbKey:p.thumbKey}:null,async()=>{
     const dest=map.get(p.id);
     if(!dest)throw Error("No upload destination returned.");
     const data=await v.db.getFirstAsync<{image:Uint8Array<ArrayBuffer>;thumbnail:Uint8Array<ArrayBuffer>}>(
      "SELECT image,thumbnail FROM offline_photos WHERE owner=? AND reportId=? AND id=?",v.owner,reportId,p.id);
     if(!data)throw Error("The photo is no longer on this device.");
     const transfers=await Promise.allSettled([put(dest.uploadUrl,data.image,guard),put(dest.thumbUploadUrl,data.thumbnail,guard)]);
     if(transfers.some(t=>t.status==="rejected"))throw Error("The connection interrupted the photo upload.");
     return {storageKey:dest.storageKey,thumbKey:dest.thumbKey};
     },async receipt=>{
     guard();
     await v.db.runAsync("UPDATE offline_photos SET storageKey=?,thumbKey=? WHERE owner=? AND reportId=? AND id=?",receipt.storageKey,receipt.thumbKey,v.owner,reportId,p.id);
   });
  },async(receipt,index)=>{
   const p=batch[index];guard();
   await registerThenRemove(async()=>{await client.photos.register({reportId,roomId:p.roomId,itemId:p.itemId,...receipt,width:p.width,height:p.height,caption:p.caption,clientId:p.id,contentType:"image/jpeg"});},()=>finish(p));
  });
  failed+=results.filter(r=>r.status==="rejected").length;
  // Don't start another group if connectivity failed. Previously confirmed rows stay confirmed.
  if(failed)break;
 }
 return {synced,remaining:queued.length-synced,reason:plan.blocked[0]?.reason??(failed?"Some uploads were interrupted. Reconnect and tap Sync photos again.":"")};
}
