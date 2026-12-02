/** Geometry measured in the same window coordinates. Never shrink twice if Android already resized. */
export function keyboardOverlap(viewportBottom:number,keyboardTop:number|null){
 return keyboardTop===null?0:Math.max(0,Math.ceil(viewportBottom-keyboardTop));
}
export function revealOffset(offset:number,fieldTop:number,fieldHeight:number,viewTop:number,viewBottom:number,margin=20){
 const top=viewTop+margin,bottom=viewBottom-margin;
 if(bottom<=top)return Math.max(0,offset);
 const delta=fieldHeight>bottom-top||fieldTop<top?fieldTop-top:Math.max(0,fieldTop+fieldHeight-bottom);
 return Math.max(0,offset+delta);
}
