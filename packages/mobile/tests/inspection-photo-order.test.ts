import {describe,expect,test} from "bun:test";
import {applyPhotoOrder,inspectionPhotoScope,photoOrderGroups,scopedInspectionPhotos,validatePhotoOrder} from "../../web/src/shared/inspection-photo-order";
import {orderedPhotoPipeline} from "../lib/photo-upload";

describe("Photo ordering in the inspection workspace",()=>{
 const photos=[
  {id:"item-2",roomId:"room1",itemId:"item-a",sortOrder:1,caption:"second"},
  {id:"room-2",roomId:"room1",sortOrder:1,caption:"room second"},
  {id:"other-1",roomId:"room1",itemId:"item-b",sortOrder:0,caption:"unrelated"},
  {id:"item-1",roomId:"room1",itemId:"item-a",sortOrder:0,caption:"first"},
  {id:"room-1",roomId:"room1",sortOrder:0,caption:"room first"},
  {id:"cover",clientId:"mid-term-cover",sortOrder:0,caption:"cover"},
 ];
 test("preserves identities, attachment and metadata",()=>{
  const before=["item-1","item-2"],ordered=["item-2","item-1"];
  expect(validatePhotoOrder(photos,before,ordered)?.scope).toBe("item:item-a");
  const reordered=applyPhotoOrder(photos,ordered);
  expect(scopedInspectionPhotos(reordered,"item:item-a").map(p=>p.caption)).toEqual(["second","first"]);
  expect(reordered.find(p=>p.id==="other-1")).toBe(photos[2]!);
  expect(reordered.find(p=>p.id==="item-2")?.itemId).toBe("item-a");
  expect(scopedInspectionPhotos(reordered,"room:room1").map(p=>p.id)).toEqual(["room-1","room-2"]);
 });
 test("rejects a stale, partial, duplicate or cross-scope permutation; cover never changes",()=>{
  expect(validatePhotoOrder(photos,["item-2","item-1"],["item-1","item-2"])).toBeNull();
  expect(validatePhotoOrder(photos,["item-1"],["item-1"])).toBeNull();
  expect(validatePhotoOrder(photos,["item-1","item-2"],["item-2","item-2"])).toBeNull();
  expect(validatePhotoOrder(photos,["item-1","room-1"],["room-1","item-1"])).toBeNull();
  expect(validatePhotoOrder(photos,["cover","room-1"],["room-1","cover"])).toBeNull();
  expect(validatePhotoOrder([...photos,{id:"item-3",itemId:"item-a",sortOrder:2}],["item-1","item-2"],["item-2","item-1"])).toBeNull();
  expect(inspectionPhotoScope(photos[5]!)).toBeNull();
  expect(photoOrderGroups(photos).map(g=>g.scope).sort()).toEqual(["item:item-a","room:room1"]);
 });
 test("equal legacy positions have deterministic IDs",()=>{
  const ties=[{id:"p2",itemId:"door",sortOrder:0},{id:"p1",itemId:"door",sortOrder:0}];
  expect(scopedInspectionPhotos(ties,"item:door").map(p=>p.id)).toEqual(["p1","p2"]);
 });
 test("an interrupted queued upload blocks only later registration in the same scope",async()=>{
  const input=[{id:"a",scope:"item1"},{id:"b",scope:"item2"},{id:"c",scope:"item1"},{id:"d",scope:"item2"}];
  const receipts:string[]=[],registered:string[]=[];
  const result=await orderedPhotoPipeline(input,async p=>{if(p.id==="a")throw Error("no signal");receipts.push(p.id);return p.id;},async id=>{registered.push(id);},3,p=>p.scope);
  expect(registered).toEqual(["b","d"]);
  expect(receipts.sort()).toEqual(["b","c","d"]);
  expect(result.map(r=>r.status)).toEqual(["rejected","fulfilled","rejected","fulfilled"]);
  // Retrying can still register the earlier row and then the retained later receipt.
  const resumed:string[]=[];
  await orderedPhotoPipeline(input.filter(p=>p.scope==="item1"),async p=>p.id,async id=>{resumed.push(id);},3,p=>p.scope);
  expect(resumed).toEqual(["a","c"]);
 });
});

