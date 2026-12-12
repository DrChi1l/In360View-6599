import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestPhotoRoom, photoDestination } from "../lib/guru-room-match.ts";
const k={id:"k",name:"Kitchen"},b={id:"b",name:"Bathroom"},w={id:"w",name:"Downstairs WC"},
  l={id:"l",name:"Living Room"},h={id:"h",name:"Entrance / Hallway"},d={id:"d",name:"Bedroom 1"},d2={id:"d2",name:"Bedroom 2"},
  o={id:"o",name:"Open plan kitchen / living room"};
const v=(label:string,confidence=.89,view:"full"|"centre"|"detail"="full")=>({label,confidence,view});
const result=(labels:ReturnType<typeof v>[],...rooms:typeof k[])=>suggestPhotoRoom(labels,rooms);
test("clear whole-scene labels propose the actual saved room",()=>{
 for(const [label,room] of [["kitchen",k],["bathroom interior",b],["living_room",l],["hallway",h],["bedroom",d]] as const)
   assert.equal(result([v(label)],k,b,l,h,d).room?.id,room.id);
});
test("scene evidence from crops does not assign a room",()=>{
 assert.equal(result([v("kitchen",.99,"centre"),v("bathroom",.95,"detail")],k,b).room,null);
});
test("independent distinctive room clues can support a room; repeated synonyms do not count twice",()=>{
 assert.equal(result([v("fridge",.84),v("oven",.78)],k,b).room?.id,k.id);
 assert.equal(result([v("fridge",.95),v("refrigerator",.94),v("dishwasher",.90)],k,b).room,null);
 assert.equal(result([v("bathtub"),v("toilet",.75)],k,b).room?.id,b.id);
});
test("generic objects and one close-up do not select a room",()=>{
 for(const label of ["sink","toilet","bath tub","window","door","floor","furniture","room","bed","sofa","Kitchen cabinet","cooktop"])
   assert.equal(result([v(label,.99)],k,b,l,d,h).room,null,label);
});
test("a duplicate room type, open plan or WC requires confirmation",()=>{
 assert.deepEqual(result([v("bedroom")],d,d2).candidates.map(r=>r.id),["d","d2"]);
 assert.equal(result([v("bedroom")],d,d2).room,null);
 assert.equal(result([v("kitchen"),v("living room",.82)],o,k,l).room,null);
 assert.equal(result([v("kitchen")],o).room,null);
 assert.equal(result([v("open plan kitchen")],o).room?.id,o.id);
 assert.equal(result([v("bathroom")],b,w).room,null);
 assert.equal(result([v("bathroom")],w).room,null);
});
test("never guesses an absent room or takes bad confidence values",()=>{
 assert.equal(result([v("kitchen")],b).room,null);
 assert.equal(result([v("kitchen",.65)],k).room,null);
 assert.equal(result([v("kitchen",NaN),v("kitchen",1.5)],k,b).room,null);
});

test("destinations cannot upload to the wrong room, a deleted item or an unconfirmed room",()=>{
 const rooms=[{...k,items:[{id:"k-sink"}]},{...b,items:[{id:"b-basin"}]}];
 assert.deepEqual(photoDestination(rooms,k.id,"k-sink"),{roomId:"k",itemId:"k-sink"});
 assert.deepEqual(photoDestination(rooms,b.id,null),{roomId:"b",itemId:null});
 assert.equal(photoDestination(rooms,b.id,"k-sink"),null);
 assert.equal(photoDestination(rooms,k.id,"removed"),null);
 assert.equal(photoDestination(rooms,k.id,undefined),null);
 assert.equal(photoDestination(rooms,undefined,null),null);
});
