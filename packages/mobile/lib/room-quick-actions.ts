export function cleanRoomName(raw:string){
 if(/[\u0000-\u001f\u007f]/u.test(raw)) return null;
 const value=raw.trim();
 return value.length>0&&value.length<=120?value:null;
}
export function roomEvidenceCount(room:{id:string;items:readonly {id:string}[]},photos:readonly {roomId?:string|null;itemId?:string|null}[]){
 const items=new Set(room.items.map(item=>item.id));
 return photos.filter(photo=>photo.roomId===room.id||!!photo.itemId&&items.has(photo.itemId)).length;
}
export function roomDeletionReason(roomCount:number,evidenceCount:number,offline=false){
 if(roomCount<=1)return "Keep at least one room in the report.";
 if(offline&&evidenceCount>0)return "This room has saved photos. Keep the room or review its photos before deleting.";
 return undefined;
}
