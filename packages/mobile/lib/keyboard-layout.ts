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

type WindowBox = {
 measureInWindow: (callback:(x:number,y:number,width:number,height:number)=>void)=>void;
};

export function revealFocusedInput(
 viewport:WindowBox,
 field:WindowBox,
 stillFocused:()=>boolean,
 position:()=>{offset:number;keyboardTop:number|null},
 scrollTo:(next:number)=>void,
) {
 viewport.measureInWindow((_x,viewTop,_w,viewHeight)=>{
  if(!stillFocused()||viewHeight<=0)return;
  field.measureInWindow((_fx,fieldTop,_fw,fieldHeight)=>{
   if(!stillFocused()||fieldHeight<=0)return;
   const {offset,keyboardTop}=position();
   const bottom=Math.min(viewTop+viewHeight,keyboardTop??Infinity);
   const target=revealOffset(offset,fieldTop,fieldHeight,viewTop,bottom);
   if(Math.abs(target-offset)>5)scrollTo(target);
  });
 });
}
