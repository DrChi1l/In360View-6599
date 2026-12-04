import {test,expect} from "bun:test";
import {groupSplit,accuracy,GURU_LABELS} from "../src/api/lib/guru-training";
test("group split stays stable for the same property",()=>{expect(groupSplit("Property-001")).toBe(groupSplit(" property-001 "));expect(new Set(Array.from({length:100},(_,i)=>groupSplit("group-"+i))).size).toBe(2);});
test("accuracy excludes untested examples and tracks two predictions",()=>{expect(accuracy([{label:"Door handle",baseline:"Door",assisted:"Door handle"},{label:"Flooring",baseline:null,assisted:null}])).toEqual({tested:1,baselineCorrect:0,assistedCorrect:1});});
test("taxonomy separates intended fixture from surrounding items",()=>{expect(GURU_LABELS).toContain("Door frame");expect(GURU_LABELS).toContain("Door handle");expect(new Set(GURU_LABELS).size).toBe(GURU_LABELS.length);});

import {parseGuruLabel,guruCloudConfigured} from "../src/api/lib/guru-cloud";
test("cloud predictions are restricted to known labels",()=>{expect(parseGuruLabel("Door handle")).toBe("Door handle");expect(parseGuruLabel("  flooring ")).toBe("Flooring");expect(parseGuruLabel("unknown object")).toBe("Other / uncertain");});

import {guruExampleSchema,guruGroupSchema,guruExampleErrors} from "../src/api/lib/guru-training";
test("training save accepts short codes, spaces and phone form values",()=>{
 const payload={propertyGroup:"Property 001",room:"Entrance / hallway",label:"Door handle",description:"",framing:"detail",image:"abcd",permission:true};
 expect(guruExampleSchema.parse(payload).propertyGroup).toBe("property-001");
 expect(guruGroupSchema.parse("1")).toBe("1");
 expect(groupSplit("Property 001")).toBe(groupSplit("property-001"));
 expect(guruExampleErrors({...payload,propertyGroup:"flat / 1"})).toContain("propertyGroup");
 expect(guruExampleErrors({...payload,permission:false})).toContain("permission");
 expect(guruExampleErrors({...payload,image:""})).toContain("image");
});

import {matchGuruItem,guruRoom} from "../src/web/lib/guru-sort";
test("sort only maps a unique intended subject to an existing room item",()=>{const items=[{id:"a",name:"Floor"},{id:"b",name:"Door"},{id:"c",name:"Door handle"}];expect(matchGuruItem("Flooring",items)).toBe("a");expect(matchGuruItem("Door handle",items)).toBe("c");expect(matchGuruItem("Door frame",items)).toBe("");expect(matchGuruItem("Other / uncertain",items)).toBe("");expect(matchGuruItem("Door",[{id:"a",name:"Door"},{id:"b",name:"Door"}])).toBe("");expect(guruRoom("Kitchen diner")).toBe("Kitchen");});

import {INVENTORY_VISION_GUIDANCE} from "../src/api/lib/guru-inventory-knowledge";
test("report vocabulary maps combined categories without ambiguous guessing",()=>{
 expect(matchGuruItem("Door frame",[{id:"a",name:"Door Frame & Skirting"}])).toBe("a");
 expect(matchGuruItem("Door handle",[{id:"a",name:"Door (Internal)"},{id:"b",name:"Front Door"}])).toBe("");
 expect(matchGuruItem("Door handle",[{id:"a",name:"Door (Internal)"},{id:"b",name:"Door handle"}])).toBe("b");
 expect(matchGuruItem("Window sill",[{id:"a",name:"Windows and Sills"}])).toBe("a");
 expect(matchGuruItem("Worktop",[{id:"a",name:"Kitchen Worksurfaces"}])).toBe("a");
 expect(INVENTORY_VISION_GUIDANCE).toContain("tenant responsibility");
});

test("Guru recognises a Vercel function request credential without trusting it off-platform",()=>{
 const headers=new Headers({"x-vercel-oidc-token":"test-token"});
 expect(guruCloudConfigured(headers,{VERCEL:"1"})).toBe(true);
 expect(guruCloudConfigured(headers,{})).toBe(false);
 expect(guruCloudConfigured(new Headers(),{VERCEL:"1"})).toBe(false);
 expect(guruCloudConfigured(undefined,{AI_GATEWAY_API_KEY:"local-key"})).toBe(true);
 expect(guruCloudConfigured(undefined,{VERCEL_OIDC_TOKEN:"local-oidc"})).toBe(true);
});
