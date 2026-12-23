import {isExactInspectionPermutation,sameInspectionOrder} from "./inspection-structure";

/** Only ordering inside a single attachment scope is editable; never transfer a photo. */
export type InspectionPhotoLocation={
 id:string;roomId?:string|null;itemId?:string|null;meterId?:string|null;keyId?:string|null;alarmId?:string|null;sortOrder?:number|null;clientId?:string|null;
};
export const MAX_PHOTO_REORDER=2500;
export function inspectionPhotoScope(photo:InspectionPhotoLocation):string|null{
 if(photo.clientId==="mid-term-cover")return null;
 if(photo.meterId)return "meter:"+photo.meterId;
 if(photo.keyId)return "key:"+photo.keyId;
 if(photo.alarmId)return "alarm:"+photo.alarmId;
 if(photo.itemId)return "item:"+photo.itemId;
 if(photo.roomId)return "room:"+photo.roomId;
 return "overview";
}
export function compareInspectionPhotoOrder(a:InspectionPhotoLocation,b:InspectionPhotoLocation){
 const diff=(a.sortOrder??0)-(b.sortOrder??0);
 return diff || (a.id<b.id?-1:a.id>b.id?1:0);
}
export function scopedInspectionPhotos<T extends InspectionPhotoLocation>(rows:readonly T[],scope:string){
 return rows.filter(row=>inspectionPhotoScope(row)===scope).sort(compareInspectionPhotoOrder);
}
export function photoOrderGroups<T extends InspectionPhotoLocation>(rows:readonly T[]){
 const groups=new Map<string,T[]>();
 for(const row of rows){
  const scope=inspectionPhotoScope(row);
  if(scope===null)continue;
  const group=groups.get(scope)??[];
  group.push(row);groups.set(scope,group);
 }
 return [...groups.entries()].filter(([,rows])=>rows.length>1&&rows.length<=MAX_PHOTO_REORDER)
  .map(([scope,photos])=>({scope,photos:photos.sort(compareInspectionPhotoOrder)}));
}
/** Reordering is a complete permutation of exactly one live scope. A stale or
 * cross-scope change must never silently overwrite someone else's work. */
export function validatePhotoOrder<T extends InspectionPhotoLocation>(rows:readonly T[],before:readonly string[],ordered:readonly string[]){
 if(before.length<2||before.length>MAX_PHOTO_REORDER||!isExactInspectionPermutation(before,ordered))return null;
 const anchor=rows.find(p=>p.id===before[0]);
 const scope=anchor&&inspectionPhotoScope(anchor);
 if(!scope)return null;
 const current=scopedInspectionPhotos(rows,scope);
 if(!sameInspectionOrder(current.map(p=>p.id),before))return null;
 return {scope,photos:current};
}
export function applyPhotoOrder<T extends InspectionPhotoLocation>(photos:readonly T[],order:readonly string[]):T[]{
 const indexes=new Map(order.map((id,i)=>[id,i]));
 return photos.map(p=>indexes.has(p.id)?{...p,sortOrder:indexes.get(p.id)!}:p).sort(compareInspectionPhotoOrder);
}
