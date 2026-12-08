import {expect,test} from "bun:test";
import {pinchDistance,stepPinch} from "../lib/camera-zoom";
import {itemPhotoSlots,MOBILE_PHOTO_BATCH_LIMIT} from "../../web/src/api/lib/evidence-photo-limits";

const fingers=(distance:number)=>[{pageX:0,pageY:0},{pageX:distance,pageY:0}];
test("only two distinct touches start zooming",()=>{
 expect(pinchDistance(fingers(100))).toBe(100);
 expect(pinchDistance(fingers(1))).toBeNull();
 expect(pinchDistance(fingers(100).slice(0,1))).toBeNull();
 expect(pinchDistance([...fingers(100),{pageX:30,pageY:60}])).toBeNull();
});
test("pinching apart zooms in and bringing fingers together zooms out",()=>{
 const near={distance:100,zoom:0};
 const far=stepPinch(near,200);
 expect(far.zoom).toBeCloseTo(0.24);
 expect(stepPinch(far,100).zoom).toBeCloseTo(0);
});
test("limits are clamped and reversal at the max responds immediately",()=>{
 const cap=stepPinch({distance:100,zoom:.95},400);
 expect(cap.zoom).toBe(1);
 expect(stepPinch(cap,390).zoom).toBeLessThan(1);
 expect(stepPinch({distance:100,zoom:.05},30).zoom).toBe(0);
});
test("25 total item slots include online and queued evidence",()=>{
 expect(MOBILE_PHOTO_BATCH_LIMIT).toBe(25);
 expect(itemPhotoSlots(0,0)).toBe(25);
 expect(itemPhotoSlots(15,9)).toBe(1);
 expect(itemPhotoSlots(15,10)).toBe(0);
 expect(itemPhotoSlots(26,0)).toBe(0);
});
