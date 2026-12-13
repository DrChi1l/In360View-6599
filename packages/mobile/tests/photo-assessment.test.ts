import {expect,test} from "bun:test";
import {assessmentPatch,destinationMatches,mergePhotoAssessment,readPhotoAssessment} from "../lib/photo-assessment";
const blank=readPhotoAssessment({});
test("unknown or omitted ratings don't become defaults",()=>expect(readPhotoAssessment({condition:"nonsense",notes:null})).toEqual({condition:null,cleanliness:null,notes:""}));
test("a new assessment updates only the chosen fields",()=>{
 expect(assessmentPatch(blank,{...blank,condition:"fair"})).toEqual({condition:"fair"});
 expect(assessmentPatch({...blank,cleanliness:"clean"},{...blank,cleanliness:null})).toEqual({cleanliness:null});
});
test("keep concurrent changes to untouched fields",()=>{
 expect(mergePhotoAssessment({...blank,notes:"Already remarked"},{before:blank,after:{...blank,condition:"poor"}})).toEqual({condition:"poor"});
});
test("a genuinely conflicting edit is held, an identical retry is harmless",()=>{
 const change={before:blank,after:{...blank,condition:"fair" as const}};
 expect(mergePhotoAssessment({...blank,condition:"good"},change)).toBeNull();
 expect(mergePhotoAssessment({...blank,condition:"fair"},change)).toEqual({});
});
test("room search matches individual terms without depending on their ordering",()=>{
 expect(destinationMatches("Front door & security","security door")).toBe(true);
 expect(destinationMatches("Doors & frames","oven")).toBe(false);
});
