// The order displayed in the room is authoritative; names are never used as IDs.
export function inspectionItemNeighbours<T extends {id:string;name:string}>(items:readonly T[],id:string){
 const index=items.findIndex(item=>item.id===id);
 if(index<0)return {previous:undefined,next:undefined};
 return {previous:items[index-1],next:items[index+1]};
}
