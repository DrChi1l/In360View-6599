import {expect,test} from "bun:test";
import {alphabeticAssessmentItems,applyGuruAssessment,itemAssessmentStatus,pendingAssessmentItems} from "../src/shared/guru-assessments";

test("assessment rows alone are sorted alphabetically, with stable ties and natural names",()=>{
 const items=[{name:"Walls",id:"w"},{name:"door & frames",id:"d1"},{name:"Door & Frames",id:"d2"},{name:"Floor",id:"f"},{name:"Window 10",id:"x10"},{name:"Window 2",id:"x2"}];
 expect(alphabeticAssessmentItems(items).map(i=>i.id)).toEqual(["d1","d2","f","w","x2","x10"]);
 expect(items.map(i=>i.id)).toEqual(["w","d1","d2","f","x10","x2"]);
});
test("assessment status does not infer ratings from photo assignments",()=>{
 const value={condition:null,cleanliness:null,notes:""};
 expect(itemAssessmentStatus(value)).toBe("To do");
 expect(itemAssessmentStatus(value,0,2)).toBe("In progress");
 expect(itemAssessmentStatus({...value,notes:"Mark on frame"})).toBe("In progress");
 expect(itemAssessmentStatus({...value,condition:"good",cleanliness:"clean"})).toBe("Assessed");
 expect(itemAssessmentStatus({...value,condition:"na",cleanliness:"na"})).toBe("Assessed");
});
test("edited blank comments differ from untouched fields and never replace descriptions",()=>{
 const item={id:"door",name:"Door & frames",condition:"good",cleanliness:"clean",notes:"old",description:"Wooden door",changeStatus:"changed"};
 const edits={door:{notes:""},removed:{condition:"damaged"}};
 expect(pendingAssessmentItems(["door"],edits)).toEqual([{id:"door",notes:""}]);
 expect(applyGuruAssessment([item],edits)).toEqual([{...item,notes:""}]);
});
