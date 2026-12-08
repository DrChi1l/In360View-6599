import { ITEM_PHOTO_LIMIT } from "../../web/src/api/lib/evidence-photo-limits";
export { ITEM_PHOTO_LIMIT };
export type PhotoTarget = {roomId:string|null;itemId:string|null};
export type QueuedPhoto = PhotoTarget & {id:string};
type RemotePhoto = PhotoTarget & {clientId:string|null};
export type ReportPhotoState = {
  editable:boolean;
  rooms:readonly {id:string;items:readonly {id:string}[]}[];
  photos:readonly RemotePhoto[];
};
export function planOfflinePhotoSync<T extends QueuedPhoto>(queued:readonly T[], report:ReportPhotoState) {
  const confirmed = new Set(report.photos.flatMap(p=>p.clientId?[p.clientId]:[]));
  const itemCounts = new Map<string,number>();
  for (const p of report.photos) if (p.itemId) itemCounts.set(p.itemId,(itemCounts.get(p.itemId)??0)+1);
  const ready:T[] = [], alreadySaved:T[] = [], blocked:{photo:T;reason:string}[] = [];
  for (const photo of queued) {
    if (confirmed.has(photo.id)) { alreadySaved.push(photo); continue; }
    if (!report.editable) { blocked.push({photo,reason:"The report is not an editable draft."}); continue; }
    const room=report.rooms.find(r=>r.id===photo.roomId);
    if ((photo.roomId&&!room) || (photo.itemId&&!room?.items.some(i=>i.id===photo.itemId))) {
      blocked.push({photo,reason:"A room or item no longer exists in the online report."}); continue;
    }
    if (photo.itemId) {
      const count=itemCounts.get(photo.itemId)??0;
      if (count>=ITEM_PHOTO_LIMIT) { blocked.push({photo,reason:`An item has reached its ${ITEM_PHOTO_LIMIT}-photo limit.`}); continue; }
      itemCounts.set(photo.itemId,count+1);
    }
    ready.push(photo);
  }
  return {ready,alreadySaved,blocked};
}

export async function preparePhotoReceipt<R>(receipt:R|null,transfer:()=>Promise<R>,persist:(r:R)=>Promise<void>){
  if(receipt)return receipt;
  const next=await transfer();
  await persist(next);
  return next;
}
export async function registerThenRemove(register:()=>Promise<void>,remove:()=>Promise<void>){
  await register();
  await remove();
}
