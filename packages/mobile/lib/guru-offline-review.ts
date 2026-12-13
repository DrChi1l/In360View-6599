type Assessment={condition?:string|null;cleanliness?:string|null};
type Room=Assessment&{id:string;name:string;completed:boolean;items:readonly (Assessment&{id:string})[]};
type Evidence={reportId:string;roomId?:string|null;itemId?:string|null;synced:number};
type ReviewInput={reportId:string;rooms:readonly Room[];photos:readonly Evidence[];savePending:boolean;invalidPropertyChecks:boolean};

export function guruOfflineReview({reportId,rooms,photos,savePending,invalidPropertyChecks}:ReviewInput){
 const linked=new Map(rooms.map(r=>[r.id,new Set(r.items.map(i=>i.id))]));
 const withPhotos=new Map<string,number>();
 let pendingPhotos=0,unlinkedPhotos=0,reportPhotos=0;
 for(const p of photos){
  if(p.reportId!==reportId)continue;
  if(!p.synced)pendingPhotos++;
  if(!p.roomId){if(p.itemId)unlinkedPhotos++;else reportPhotos++;continue;}
  const items=linked.get(p.roomId);
  if(!items||(p.itemId&&!items.has(p.itemId))){unlinkedPhotos++;continue;}
  withPhotos.set(p.roomId,(withPhotos.get(p.roomId)??0)+1);
 }
 const findings=rooms.flatMap(r=>{
  const reasons:string[]=[];
  if(!r.completed)reasons.push("Not marked complete");
  const missing=r.items.filter(i=>!i.condition||!i.cleanliness).length;
  if(missing)reasons.push(missing===1?"1 item missing a condition or cleanliness rating":missing+" items missing a condition or cleanliness rating");
  if(!withPhotos.has(r.id))reasons.push("No photos linked to this room");
  return reasons.length?[{id:r.id,name:r.name,reasons}]:[];
 });
 return {rooms:findings,empty:!rooms.length,savePending,invalidPropertyChecks,pendingPhotos,unlinkedPhotos,reportPhotos};
}
export type GuruOfflineReadiness=ReturnType<typeof guruOfflineReview>;
