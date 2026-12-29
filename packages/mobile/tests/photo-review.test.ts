import {expect,test} from "bun:test";
import {adjacentPhoto,FULL_CROP,moveCropCorner,pixelCrop,reviewSwipeDirection} from "../lib/photo-review";
test("swipe in both directions without jumping at either end",()=>{
 const photos=[{id:"a"},{id:"b"},{id:"c"}];
 expect(adjacentPhoto(photos,"b",1)).toEqual(photos[2]);
 expect(adjacentPhoto(photos,"b",-1)).toEqual(photos[0]);
 expect(adjacentPhoto(photos,"a",-1)).toBeUndefined();
 expect(adjacentPhoto(photos,"c",1)).toBeUndefined();
 expect(adjacentPhoto(photos,"unknown",1)).toBeUndefined();
 expect(reviewSwipeDirection(-95,5)).toBe(1);
 expect(reviewSwipeDirection(95,5)).toBe(-1);
 expect(reviewSwipeDirection(5,-95)).toBeNull();
 expect(reviewSwipeDirection(25,0)).toBeNull();
});
test("crop corners clamp to the original and cannot cross",()=>{
 expect(moveCropCorner(FULL_CROP,"start",-1,-1)).toEqual(FULL_CROP);
 expect(moveCropCorner(FULL_CROP,"end",1,1)).toEqual(FULL_CROP);
 const frame=moveCropCorner(moveCropCorner(FULL_CROP,"start",.1,.2),"end",-.1,-.2);
 expect(pixelCrop(frame,1000,500)).toEqual({originX:100,originY:100,width:800,height:300});
 const tiny=moveCropCorner(frame,"start",1,1);
 const result=pixelCrop(tiny,1000,500);
 expect(result.width).toBeGreaterThanOrEqual(79);
 expect(result.height).toBeGreaterThanOrEqual(39);
 expect(result.originX+result.width).toBeLessThanOrEqual(1000);
 expect(result.originY+result.height).toBeLessThanOrEqual(500);
});
test("crop uses actual oriented dimensions, not display bounds",()=>{
 expect(pixelCrop(FULL_CROP,3024,4032)).toEqual({originX:0,originY:0,width:3024,height:4032});
 expect(pixelCrop(FULL_CROP,4032,3024)).toEqual({originX:0,originY:0,width:4032,height:3024});
 expect(()=>pixelCrop(FULL_CROP,0,0)).toThrow();
});
