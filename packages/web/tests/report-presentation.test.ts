import { expect,test } from "bun:test";
import { splitInventoryItems, distinctDescription, cleanAddress } from "../src/api/lib/report-presentation";
test("template names are not evidence of presence",()=>{
 const a={id:"a",name:"Walls",description:"Walls."}, b={id:"b",name:"Oven",condition:"fair"}, c={id:"c",name:"Sofa"}, d={id:"d",name:"Door",previousItemId:"old"};
 const split=splitInventoryItems([a,b,c,d],new Set(["c"]));
 expect(split.recorded.map(x=>x.id)).toEqual(["b","c","d"]);
 expect(split.unassessed.map(x=>x.id)).toEqual(["a"]);
 expect(distinctDescription(a)).toBe("");
});
test("preserves explicit notes and N/A ratings",()=>{
 expect(splitInventoryItems([{id:"a",name:"Table",condition:"na"},{id:"b",name:"Wall",notes:"Small mark"}],new Set()).recorded.length).toBe(2);
});
test("omits placeholder address values",()=>expect(cleanAddress(["50 Sample Road","—",null,"N/A"])).toBe("50 Sample Road"));
