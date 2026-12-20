import {expect,test} from "bun:test";
import type { GestureResponderEvent, PanResponderGestureState } from "react-native";
import {inspectionPhotoSwipe, inspectionPhotoSwipeResponder, type InspectionPhotoSwipe} from "../lib/inspection-photo-swipe";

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

const e = {} as GestureResponderEvent;
const touch = (numberActiveTouches: number, dx = 0, dy = 0) =>
 ({ numberActiveTouches, dx, dy }) as PanResponderGestureState;

test("claims the photo on touch-down and acts only on release", () => {
 const actions: InspectionPhotoSwipe[] = [];
 const h = inspectionPhotoSwipeResponder(true, action => actions.push(action));
 for (const [dx, dy] of [[-50, 0], [50, 2], [2, -66]]) {
  expect(h.onStartShouldSetPanResponderCapture(e, touch(1))).toBe(true);
  h.onPanResponderGrant(e, touch(1));
  h.onPanResponderMove(e, touch(1, dx, dy));
  h.onPanResponderRelease(e, touch(0, dx, dy));
 }
 expect(actions).toEqual(["next", "previous", "close"]);
});

test("does not claim disabled viewers or let a pinch or cancelled touch navigate", () => {
 const actions: InspectionPhotoSwipe[] = [];
 const h = inspectionPhotoSwipeResponder(true, action => actions.push(action));
 const disabled = inspectionPhotoSwipeResponder(false, action => actions.push(action));
 expect(disabled.onStartShouldSetPanResponderCapture(e, touch(1))).toBe(false);
 expect(h.onStartShouldSetPanResponderCapture(e, touch(2))).toBe(false);
 h.onPanResponderGrant(e, touch(1));
 h.onPanResponderStart(e, touch(2));
 h.onPanResponderRelease(e, touch(0, -100));
 h.onPanResponderGrant(e, touch(1));
 h.onPanResponderTerminate();
 h.onPanResponderRelease(e, touch(0, -100));
 expect(actions).toEqual([]);
});
