/** On background photo refresh, do not discard unsaved fields or newly added rows. */
export function mergeEvidenceRows<T extends {id?:string}>(local:readonly T[],previous:readonly T[],incoming:readonly T[]):T[]{
 const baseline=new Map(previous.filter(r=>r.id).map(r=>[r.id!,r]));
 const remote=new Map(incoming.filter(r=>r.id).map(r=>[r.id!,r]));
 const result:T[]=[];
 const present=new Set(local.flatMap(r=>r.id?[r.id]:[]));
 for(const row of local){
   if(!row.id){result.push(row);continue;}
   const before=baseline.get(row.id),next=remote.get(row.id);
   if(!before||JSON.stringify(before)!==JSON.stringify(row))result.push(row);
   else if(next)result.push(next);
 }
 for(const row of incoming)if(row.id&&!present.has(row.id)&&!baseline.has(row.id))result.push(row);
 return result;
}
