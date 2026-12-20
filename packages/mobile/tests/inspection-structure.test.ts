import {describe,expect,test} from "bun:test";
import {cloneInspectionItemShape,inspectionCloneName,inspectionDropIndex,isExactInspectionPermutation,moveInspectionRow,sameInspectionOrder} from "../../web/src/shared/inspection-structure";

describe("inspection row editing",()=>{
 test("moves by row position without replacing evidence or identity",()=>{
  const rooms=[{id:"hall",photos:["p1"]},{id:"kitchen",photos:["p2","p3"]},{id:"bath",photos:[]}];
  const moved=moveInspectionRow(rooms,0,2);
  expect(moved.map(r=>r.id)).toEqual(["kitchen","bath","hall"]);
  expect(moved[2]).toBe(rooms[0]!);
  expect(rooms.map(r=>r.id)).toEqual(["hall","kitchen","bath"]);
  expect(moveInspectionRow(moved,2,0)).toEqual(rooms);
 });
 test("short drags don't move the row; fast drags and scrolling clamp to the list",()=>{
  expect(inspectionDropIndex(1,20,45,5)).toBe(1);
  expect(inspectionDropIndex(1,24,45,5)).toBe(2);
  expect(inspectionDropIndex(3,-500,45,5)).toBe(0);
  expect(inspectionDropIndex(1,1000,45,5)).toBe(4);
  expect(inspectionDropIndex(2,NaN,45,5)).toBe(2);
  expect(moveInspectionRow(["a","b"],1,8)).toEqual(["a","b"]);
 });
 test("only whole-list permutations are accepted, and a changed baseline is detected",()=>{
  expect(isExactInspectionPermutation(["a","b","c"],["c","a","b"])).toBe(true);
  for(const ids of [["a","a","b"],["a","b","tenant-b"],["a","b"],["a","b","c","d"]])expect(isExactInspectionPermutation(["a","b","c"],ids)).toBe(false);
  expect(isExactInspectionPermutation(["a","a"],["a","a"])).toBe(false);
  expect(sameInspectionOrder(["a","b"],["b","a"])).toBe(false);
  expect(sameInspectionOrder(["a","b"],["a","b"])).toBe(true);
 });
 test("clones carry only name and quantity, not the observation or a physical previous-item match",()=>{
  const source={name:"Door",quantity:1,condition:"damaged",cleanliness:"poor",notes:"Scuffed",description:"Oak",changeStatus:"changed",previousItemId:"previous-door",id:"old-door",photos:["hold"]};
  expect(cloneInspectionItemShape(source)).toEqual({name:"Door",quantity:1});
  expect(inspectionCloneName("Door",["door (COPY)","door (copy 2)"],160)).toBe("Door (copy 3)");
  expect(inspectionCloneName("A".repeat(120),[],120)).toHaveLength(120);
 });
});
