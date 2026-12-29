export type CropFrame={left:number;top:number;right:number;bottom:number};
export const FULL_CROP:CropFrame={left:0,top:0,right:1,bottom:1};
export function moveCropCorner(frame:CropFrame,corner:"start"|"end",dx:number,dy:number):CropFrame{
 const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
 return corner==="start"?{...frame,left:clamp(frame.left+dx,0,frame.right-.08),top:clamp(frame.top+dy,0,frame.bottom-.08)}:{...frame,right:clamp(frame.right+dx,frame.left+.08,1),bottom:clamp(frame.bottom+dy,frame.top+.08,1)};
}
export function pixelCrop(frame:CropFrame,width:number,height:number){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)throw Error("Photo size is unavailable.");
 const x=Math.max(0,Math.min(width-1,Math.floor(frame.left*width))),y=Math.max(0,Math.min(height-1,Math.floor(frame.top*height)));
 return {originX:x,originY:y,width:Math.max(1,Math.min(width-x,Math.round(frame.right*width)-x)),height:Math.max(1,Math.min(height-y,Math.round(frame.bottom*height)-y))};
}
export function adjacentPhoto<T extends {id:string}>(photos:readonly T[],id:string,delta:-1|1){
 const index=photos.findIndex(p=>p.id===id);
 return index<0?undefined:photos[index+delta];
}
/** Reject vertical or short drags, letting the surrounding screen scroll normally. */
export function reviewSwipeDirection(dx:number,dy:number): -1|1|null{
 return Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.3?(dx<0?1:-1):null;
}
