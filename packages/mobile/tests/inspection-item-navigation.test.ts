import {expect,test} from "bun:test";
import {inspectionItemNeighbours} from "../lib/inspection-item-navigation";
const items=[{id:"a",name:"Door & frame"},{id:"b",name:"Electrical sockets & switches"},{id:"c",name:"Window and sill"}];
test("both neighbouring labels and IDs follow saved room order",()=>{
 expect(inspectionItemNeighbours(items,"b")).toEqual({previous:items[0],next:items[2]});
 expect(inspectionItemNeighbours([items[2]!,items[1]!,items[0]!],"b")).toEqual({previous:items[2],next:items[0]});
});
test("first and last items never wrap, single and unknown items have no neighbours",()=>{
 expect(inspectionItemNeighbours(items,"a")).toEqual({previous:undefined,next:items[1]});
 expect(inspectionItemNeighbours(items,"c")).toEqual({previous:items[1],next:undefined});
 expect(inspectionItemNeighbours([items[0]!],"a")).toEqual({previous:undefined,next:undefined});
 expect(inspectionItemNeighbours(items,"missing")).toEqual({previous:undefined,next:undefined});
});
test("identical names cannot confuse navigation",()=>{
 const duplicate=[{id:"a",name:"Door"},{id:"b",name:"Door"},{id:"c",name:"Door"}];
 expect(inspectionItemNeighbours(duplicate,"b")).toEqual({previous:duplicate[0],next:duplicate[2]});
});
