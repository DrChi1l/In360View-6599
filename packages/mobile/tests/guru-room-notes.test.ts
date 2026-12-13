import {describe,expect,test} from "bun:test";
import {applyGuruRoomNotes,previewGuruRoomNotes} from "../lib/guru-room-notes";

const items=[
 {id:"a",name:"Wardrobe",notes:"Original entry.",condition:"fair",quantity:2},
 {id:"b",name:"Window",notes:"",condition:null,quantity:1},
];
describe("Guru room notes",()=>{
 test("previews multiple observations and appends exactly to existing notes after approval",()=>{
  const preview=previewGuruRoomNotes("wardrobe: Small chip on the left edge.\nWindow, Two keys present.\nWardrobe: Surface clean.",items);
  expect(preview.errors).toEqual([]);
  const got=applyGuruRoomNotes(items,preview);
  expect(got).toEqual([{...items[0],notes:"Original entry.\nSmall chip on the left edge.\nSurface clean."},
   {...items[1],notes:"Two keys present."}]);
  expect(items[0].notes).toBe("Original entry.");
 });
 test("unknown, ambiguous, and incomplete lines stop the whole apply",()=>{
  const dup=[...items,{...items[1],id:"c"}];
  const proposed=previewGuruRoomNotes("Wardrobe: Chipped.\nRadiator: Warm.\nWindow: Mark.\nUnassigned observation",dup);
  expect(proposed.errors.map(e=>e.line)).toEqual([2,3,4]);
  expect(applyGuruRoomNotes(dup,proposed)).toBeNull();
 });
 test("replaying a line doesn't duplicate an existing observation",()=>{
  const plan=previewGuruRoomNotes("Wardrobe:  ORIGINAL entry.\nWindow: Closed.\nWindow: Closed.",items);
  expect(plan.unchanged).toBe(2);
  expect(applyGuruRoomNotes(items,plan)?.[1].notes).toBe("Closed.");
 });
 test("changes after preview cannot be overwritten",()=>{
  const plan=previewGuruRoomNotes("Wardrobe: New chip.",items);
  expect(applyGuruRoomNotes([{...items[0],notes:"New human edit."},items[1]],plan)).toBeNull();
  expect(applyGuruRoomNotes([{...items[0],name:"Cupboard"},items[1]],plan)).toBeNull();
 });
 test("keeps notes within the existing limit",()=>{
  expect(applyGuruRoomNotes(items,previewGuruRoomNotes("x".repeat(4001),items))).toBeNull();
  const full=[{...items[0],notes:"x".repeat(3998)},items[1]];
  expect(applyGuruRoomNotes(full,previewGuruRoomNotes("Wardrobe: Damage",full))).toBeNull();
 });
});
