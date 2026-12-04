import type {PdfReportData} from "./pdf";
export type GalleryImage={id:string;label:string;storageKey:string;thumbKey:string|null};
export type GalleryFolder={id:string;name:string;images:GalleryImage[]};
export type GalleryManifest={version:1;reference:string;folders:GalleryFolder[]};
export function buildGalleryManifest(data:PdfReportData):GalleryManifest{
 const folders:GalleryFolder[]=[...data.rooms.map(r=>({id:"room-"+r.id,name:r.name,images:[]})),{id:"services",name:"Keys, meters & alarms",images:[]},{id:"general",name:"General & additional photographs",images:[]}];
 const folderById=new Map(folders.map(f=>[f.id,f]));
 const itemById=new Map(data.rooms.flatMap(r=>r.items.map(i=>[i.id,{room:r.id,name:i.name}] as const)));
 const used=new Set<string>();
 if(data.property.frontPhotoKey)folderById.get("general")!.images.push({id:"cover",label:"Property cover photograph",storageKey:data.property.frontPhotoKey,thumbKey:data.property.frontPhotoThumbKey??null});
 for(const p of data.photos){
  if(used.has(p.id)||!p.storageKey)continue;used.add(p.id);
  const item=p.itemId?itemById.get(p.itemId):undefined;
  const folder=(p.meterId||p.keyId||p.alarmId)?folderById.get("services"):folderById.get("room-"+(item?.room??p.roomId??""));
  const service=p.meterId?"Meter evidence":p.keyId?"Key evidence":p.alarmId?"Alarm evidence":null;
  (folder??folderById.get("general")!).images.push({id:p.id,label:[item?.name??service,p.caption].filter(Boolean).join(" · ")||"Room photograph",storageKey:p.storageKey,thumbKey:p.thumbKey});
 }
 for(const g of data.tenantReview?.groups??[]){
  const folder:GalleryFolder={id:"tenant-"+folders.length,name:"Tenant evidence — "+g.label,images:[]};
  for(const p of g.photos)if(p.storageKey)folder.images.push({id:"tenant-"+p.assetId,label:p.caption||"Tenant photograph",storageKey:p.storageKey,thumbKey:null});
  if(folder.images.length)folders.push(folder);
 }
 return {version:1,reference:data.report.reference??data.report.id,folders:folders.filter(f=>f.images.length)};
}
export function galleryImageLink(base:string|undefined|null,id:string){return base?base+"?photo="+encodeURIComponent(id):null;}
