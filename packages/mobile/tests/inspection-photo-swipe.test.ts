import {expect,test} from "bun:test";
import {inspectionPhotoSwipe} from "../lib/inspection-photo-swipe";

test("moves forward to the next photo on left, and back on right",()=>{
 expect(inspectionPhotoSwipe(-72,-5)).toBe("next");
 expect(inspectionPhotoSwipe(72,5)).toBe("previous");
});

test("dismisses with a deliberate upward swipe only",()=>{
 expect(inspectionPhotoSwipe(7,-85)).toBe("close");
 for (const [dx,dy] of [[0,95],[0,-50],[45,7],[80,-75],[5,5],[0,0]]) {
  expect(inspectionPhotoSwipe(dx!,dy!)).toBeNull();
 }
});

test("locks the responder early without committing to navigation early",()=>{
 expect(inspectionPhotoSwipe(-14,0,true)).toBe("next");
 expect(inspectionPhotoSwipe(0,-15,true)).toBe("close");
 expect(inspectionPhotoSwipe(0,15,true)).toBeNull();
 expect(inspectionPhotoSwipe(-10,8,true)).toBeNull();
 expect(inspectionPhotoSwipe(-14,0)).toBeNull();
});
