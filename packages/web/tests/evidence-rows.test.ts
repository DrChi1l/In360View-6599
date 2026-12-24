import {expect,test} from "bun:test";
import {mergeEvidenceRows} from "../src/shared/evidence-rows";
import {observationsForItem,guruNote} from "../src/web/lib/guru";
test("photo refresh preserves edited and unsaved rows, explicit removals, and concurrent additions",()=>{
 const a={id:"a",reading:"20"},b={id:"b",reading:"31"},c={id:"c",reading:"40"};
 const incoming=[{...a,reading:"22"},b,c,{id:"d",reading:"80"}];
 expect(mergeEvidenceRows([{...a,reading:"local"},c], [a,b],incoming)).toEqual([{...a,reading:"local"},c,{id:"d",reading:"80"}]);
 expect(mergeEvidenceRows([a,b],[a,b],incoming)).toEqual(incoming);
 expect(mergeEvidenceRows([a,b],[a,b],[a])).toEqual([a]);
});
test("every applicable observation is alphabetical, unique and not preselected",()=>{
 for(const name of ["Walls","Doors & Frames","Oven","Flooring","Radiator","Garden","Bathroom sink"]){
  const options=observationsForItem(name);
  expect(options).toEqual([...new Set(options)].sort((a,b)=>a.localeCompare(b,"en-GB",{sensitivity:"base"})));
 }
 expect(guruNote(null,null,[])).toBe("");
});
