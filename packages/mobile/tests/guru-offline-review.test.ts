import {describe,expect,test} from "bun:test";
import {guruOfflineReview} from "../lib/guru-offline-review";

const rooms=[
 {id:"a",name:"Kitchen",completed:true,items:[{id:"sink",condition:"good",cleanliness:"clean"}]},
 {id:"b",name:"Bathroom",completed:false,items:[{id:"bath",condition:null,cleanliness:"clean"},{id:"tap",condition:"good",cleanliness:null}]},
];
const check=(photos:Parameters<typeof guruOfflineReview>[0]["photos"])=>guruOfflineReview({reportId:"draft",rooms,photos,savePending:false,invalidPropertyChecks:false});
describe("Guru offline evidence review",()=>{
 test("local item photos satisfy the room check even before sync",()=>{
  const review=check([{reportId:"draft",roomId:"a",itemId:"sink",synced:0}]);
  expect(review.pendingPhotos).toBe(1);
  expect(review.rooms).toEqual([{id:"b",name:"Bathroom",reasons:["Not marked complete","2 items missing a condition or cleanliness rating","No photos linked to this room"]}]);
 });
 test("does not count report-only or other-report evidence as room photos",()=>{
  const review=check([{reportId:"draft",roomId:null,itemId:null,synced:0},
   {reportId:"other",roomId:"a",itemId:"sink",synced:0}]);
  expect(review.pendingPhotos).toBe(1);
  expect(review.reportPhotos).toBe(1);
  expect(review.rooms[0].reasons).toEqual(["No photos linked to this room"]);
 });
 test("removed and cross-room item links remain separate review warnings",()=>{
  const review=check([{reportId:"draft",roomId:"a",itemId:"bath",synced:0},
   {reportId:"draft",roomId:"removed",itemId:null,synced:0}]);
  expect(review.unlinkedPhotos).toBe(2);
  expect(review.rooms[0].reasons).toEqual(["No photos linked to this room"]);
 });
 test("room overview evidence counts and findings don't change the draft",()=>{
  const review=check([{reportId:"draft",roomId:"a",synced:1},{reportId:"draft",roomId:"b",synced:0}]);
  expect(review.rooms[0].reasons).toEqual(["Not marked complete","2 items missing a condition or cleanliness rating"]);
  expect(rooms[1].completed).toBe(false);
 });
});
