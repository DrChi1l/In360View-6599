type RoomItem={id:string;name:string;notes?:string|null};
type NotePatch={id:string;name:string;previous:string;notes:string;added:string[]};
type Issue={line:number;message:string};

const key=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
const cleanObservation=(s:string)=>s.trim().replace(/\s+/g," ");

export function previewGuruRoomNotes(input:string,items:readonly RoomItem[]){
 const errors:Issue[]=[], patches=new Map<string,NotePatch>();
 let unchanged=0;
 if(input.length>4000)return {patches:[] as NotePatch[],errors:[{line:0,message:"Keep this batch under 4,000 characters."}],unchanged};
 const names=new Map<string,RoomItem[]>();
 for(const item of items){const n=key(item.name);names.set(n,[...(names.get(n)??[]),item]);}
 for(const [i,raw] of input.split(/\r?\n/).entries()){
  const line=raw.trim();if(!line)continue;
  const colon=line.indexOf(":"),comma=line.indexOf(",");
  const delimiter=colon<0?comma:comma<0?colon:Math.min(colon,comma);
  if(delimiter<1||!line.slice(delimiter+1).trim()){
   errors.push({line:i+1,message:"Use an item name followed by a colon and your observation."});continue;
  }
  const matches=names.get(key(line.slice(0,delimiter)))??[];
  if(matches.length!==1){
   errors.push({line:i+1,message:matches.length?"More than one item has that name. Use the item editor instead.":"No item matches that name in this room."});continue;
  }
  const item=matches[0],previous=item.notes??"",old=patches.get(item.id),current=old?.notes??previous;
  const observation=cleanObservation(line.slice(delimiter+1));
  if(current.split(/\r?\n/).some(v=>key(v)===key(observation))){unchanged++;continue;}
  const notes=current.length?current+(current.endsWith("\n")?"":"\n")+observation:observation;
  if(notes.length>4000){errors.push({line:i+1,message:"That item would exceed its note limit. Use the item editor."});continue;}
  patches.set(item.id,{id:item.id,name:item.name,previous,notes,added:[...(old?.added??[]),observation]});
 }
 return {patches:[...patches.values()],errors,unchanged};
}
export type GuruRoomNotesPreview=ReturnType<typeof previewGuruRoomNotes>;

export function applyGuruRoomNotes<T extends RoomItem>(items:readonly T[],preview:GuruRoomNotesPreview):T[]|null{
 if(preview.errors.length||!preview.patches.length)return null;
 const patches=new Map(preview.patches.map(p=>[p.id,p]));
 if(patches.size!==preview.patches.length||preview.patches.some(p=>{
  const item=items.find(i=>i.id===p.id);
  return !item||item.name!==p.name||(item.notes??"")!==p.previous||
    items.filter(i=>key(i.name)===key(p.name)).length!==1;
 }))return null;
 return items.map(i=>patches.has(i.id)?{...i,notes:patches.get(i.id)!.notes}:i);
}
