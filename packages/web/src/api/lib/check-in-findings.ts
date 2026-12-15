type RatedEntry = {
  condition?: string | null;
  cleanliness?: string | null;
  notes?: string | null;
};
type RatedRoom = RatedEntry & {
  id: string;
  items: ReadonlyArray<RatedEntry & {name: string}>;
};

const flagged=(entry:RatedEntry)=>entry.condition==="poor" || entry.condition==="damaged"
  || entry.cleanliness==="poor" || entry.cleanliness==="very_poor";

/**
 * Surface short observations already recorded with an explicit adverse rating.
 * Never infer from photographs, interpret tenant comments, or auto-write findings.
 * Full room and item records remain the source of truth.
 */
export function recordedCheckInFindings(rooms:readonly RatedRoom[]) {
  const seen=new Set<string>();
  const result:{roomId:string;text:string}[]=[];
  for(const room of rooms) {
    for(const [entry,subject] of [[room,""], ...room.items.map(item=>[item,item.name] as const)] as const) {
      if(!flagged(entry))continue;
      const note=entry.notes?.trim().replace(/\s+/g," ");
      if(!note)continue;
      const key=room.id+"\u0000"+note.toLowerCase();
      const text=subject?subject+": "+note:note;
      if(seen.has(key))continue;
      seen.add(key);
      const prefix=text.slice(0,177);
      const lastSpace=prefix.lastIndexOf(" ");
      const excerpt=text.length<=180 ? text : (lastSpace>120?prefix.slice(0,lastSpace):prefix)+"…";
      result.push({roomId:room.id,text:excerpt});
      if(result.length===3)return result;
    }
  }
  return result;
}
