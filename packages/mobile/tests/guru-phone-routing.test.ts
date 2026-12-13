import {expect,test} from "bun:test";
import {guruCandidates,guruPhotoPrompt,parseGuruPhotoSuggestion} from "../lib/guru-phone-routing";
const items = [{id:"1",name:"Oven"},{id:"2",name:"Smoke alarm"},{id:"3",name:"Tap"},{id:"4",name:"TAP"},{id:"5",name:"Flooring"}];
test("excludes safety devices and ambiguous duplicate labels from the selectable list",()=>{
  expect(guruCandidates(items).map(x=>x.code)).toEqual(["I01","I05"]);
  expect(parseGuruPhotoSuggestion("I02",items)).toBeUndefined();
  expect(parseGuruPhotoSuggestion("I03",items)).toBeUndefined();
});
test("matches the exact known room item or explicit overview",()=>{
  expect(parseGuruPhotoSuggestion(" I05\n",items)).toEqual({itemId:"5",label:"Flooring"});
  expect(parseGuruPhotoSuggestion("OVERVIEW",items)).toEqual({itemId:null,label:"Room overview"});
});
test("fails closed for unclear, unknown and unexpected prose",()=>{
  for(const value of ["UNCERTAIN","I06","Could be I05","I05\nI01","Flooring","i05","I00",""]) {
    expect(parseGuruPhotoSuggestion(value,items)).toBeUndefined();
  }
});
test("room prompt separates labels and excludes unsafe candidates",()=>{
  const prompt=guruPhotoPrompt("Kitchen\n",items);
  expect(prompt).toContain("Room: Kitchen\nChoices:");
  expect(prompt).toContain('[["I01","Oven"],["I05","Flooring"]]');
  expect(prompt).not.toContain("Smoke alarm");
  expect(prompt).toContain("Never assess condition");
});
test("long custom lists stay manual rather than silently hiding destinations",()=>{
  const many=Array.from({length:61},(_,i)=>({id:String(i),name:"Item "+i}));
  expect(guruCandidates(many)).toHaveLength(0);
  expect(parseGuruPhotoSuggestion("OVERVIEW",many)).toBeUndefined();
});
