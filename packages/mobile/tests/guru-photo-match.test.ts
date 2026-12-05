import {test,expect} from "bun:test";
import {suggestPhotoItem,rankPhotoItems} from "../lib/guru-photo-match";
const L=(label:string,confidence=.94)=>({label,confidence});
const items=(...names:string[])=>names.map((name,i)=>({id:String(i),name}));
test("specific object maps to existing item",()=>expect(suggestPhotoItem([L("cooktop")],items("Oven","Hob","Windows & sills"))?.name).toBe("Hob"));
test("compound inventory titles",()=>{expect(suggestPhotoItem([L("door handle")],items("Doors & frames","Windows & sills"))?.name).toBe("Doors & frames");expect(suggestPhotoItem([L("baseboard")],items("Floor / Floor covering","Door Frame & Skirting"))?.name).toBe("Door Frame & Skirting");expect(suggestPhotoItem([L("electrical outlet")],items("Sockets & Switches","Lighting"))?.name).toBe("Sockets & Switches");});
test("UK kitchen and bathroom aliases",()=>{expect(suggestPhotoItem([L("countertop")],items("Kitchen Worksurfaces","Units & cupboards"))?.name).toBe("Kitchen Worksurfaces");expect(suggestPhotoItem([L("toilet seat")],items("WC & cistern","Basin & taps"))?.name).toBe("WC & cistern");expect(suggestPhotoItem([L("range hood")],items("Extractor","Oven & hob"))?.name).toBe("Extractor");});
test("specific items distinguished",()=>{expect(suggestPhotoItem([L("microwave oven")],items("Microwave","Oven & hob"))?.name).toBe("Microwave");expect(suggestPhotoItem([L("showerhead")],items("Shower & screen","Shower head & hose"))?.name).toBe("Shower head & hose");expect(suggestPhotoItem([L("freezer drawer")],items("Fridge","Freezer"))?.name).toBe("Freezer");});
test("unknown low confidence and broad scene are not auto-assigned",()=>{expect(suggestPhotoItem([L("room")],items("Oven"))).toBeNull();expect(suggestPhotoItem([L("oven",.45)],items("Oven"))).toBeNull();expect(suggestPhotoItem([L("kitchen",.90),L("oven")],items("Oven"))).toBeNull();});
test("competing or duplicate entries need review",()=>{expect(suggestPhotoItem([L("oven"),L("hob",.88)],items("Oven","Hob"))).toBeNull();expect(suggestPhotoItem([L("chair")],items("Dining chairs","Chair"))).toBeNull();});
test("generic materials and crop-only results need review",()=>{expect(suggestPhotoItem([L("tile")],items("Floor","Tiling & grout"))).toBeNull();expect(suggestPhotoItem([{...L("oven"),view:"centre"}],items("Oven"))).toBeNull();expect(rankPhotoItems([{...L("oven"),view:"centre"}],items("Oven"))[0]?.name).toBe("Oven");});
test("never returns an item not present in room",()=>expect(suggestPhotoItem([L("oven")],items("Walls","Ceiling"))).toBeNull());
test("comma-separated Apple labels",()=>expect(suggestPhotoItem([L("couch, sofa")],items("Sofas & chairs","Tables"))?.name).toBe("Sofas & chairs"));

test("report-derived specialist destinations",()=>{
 expect(suggestPhotoItem([L("consumer unit")],items("Fuse Board & Other Electrical Connections Under Stairs","Sockets & Switches"))?.name).toBe("Fuse Board & Other Electrical Connections Under Stairs");
 expect(suggestPhotoItem([L("toilet paper holder")],items("Bathroom Fixings","Toilet"))?.name).toBe("Bathroom Fixings");
 expect(suggestPhotoItem([L("divan base")],items("Bed Base","Mattress"))?.name).toBe("Bed Base");
 expect(suggestPhotoItem([L("fire extinguisher")],items("Fire Extinguisher and Fire Blanket","Smoke Alarm"))?.name).toBe("Fire Extinguisher and Fire Blanket");
 expect(suggestPhotoItem([L("pull cord switch")],items("Switches/Cord","Sockets & Switches"))?.name).toBe("Switches/Cord");
});
test("specific titles avoid general component confusion",()=>{
 expect(suggestPhotoItem([L("sofa")],items("Sofa","Sofa Bed"))?.name).toBe("Sofa");
 expect(suggestPhotoItem([L("mattress")],items("Mattress","Mattress Protector"))?.name).toBe("Mattress");
 expect(suggestPhotoItem([L("cabinet drawer")],items("Kitchen Drawers","Kitchen Cupboards/Units"))).toBeNull();
});

const V=(label:string,view:"full"|"centre"|"detail",confidence=.94)=>({...L(label,confidence),view});
test("centred handle wins over peripheral floor and broad room context",()=>{
 const labels=[V("kitchen","full",.94),V("floor","full",.97),V("door handle","centre",.91),V("door handle","detail",.95)];
 expect(suggestPhotoItem(labels,items("Floor","Doors & frames"),{requireCentre:true})?.name).toBe("Doors & frames");
});
test("floor covering is the subject when it dominates centre and detail",()=>{
 const labels=[V("chair","full",.96),V("floor","full",.80),V("carpet","centre",.91),V("carpet","detail",.92)];
 expect(suggestPhotoItem(labels,items("Floor / Floor covering","Sofas & chairs"),{requireCentre:true})?.name).toBe("Floor / Floor covering");
});
test("partial door frame is distinct from door and hardware when listed separately",()=>{
 const labels=[V("door","full",.94),V("door frame","centre",.94),V("door jamb","detail",.95)];
 expect(suggestPhotoItem(labels,items("Door","Door frame","Door handle"),{requireCentre:true})?.name).toBe("Door frame");
});
test("two conflicting centred subjects require review",()=>{
 const labels=[V("oven","full",.95),V("oven","centre",.94),V("hob","detail",.95)];
 expect(suggestPhotoItem(labels,items("Oven","Hob"),{requireCentre:true})).toBeNull();
});
test("one crop alone and generic materials do not trigger assignment",()=>{
 expect(suggestPhotoItem([V("door handle","centre")],items("Doors & frames"),{requireCentre:true})).toBeNull();
 expect(suggestPhotoItem([V("wood","full"),V("wood","centre"),V("wood","detail")],items("Floor","Doors & frames"),{requireCentre:true})).toBeNull();
 expect(suggestPhotoItem([V("oven","full")],items("Oven"),{requireCentre:true})).toBeNull();
});

import {referenceKeys,visualChoices,chooseReference} from "../lib/guru-photo-match";
test("reference headings separate panels, frames, skirting and compound destinations",()=>{
 expect(referenceKeys("Door Frame & Skirting").sort()).toEqual(["doorFrame","skirting"]);
 expect(referenceKeys("Doors & frames").sort()).toEqual(["door","doorFrame"]);
 expect(referenceKeys("Door (Internal)")).toEqual(["door"]);
 expect(referenceKeys("Windows & sills")).toEqual(["window"]);
 expect(referenceKeys("Oven & hob").sort()).toEqual(["hob","oven"]);
});
test("visual evidence never forces an absent or ambiguous destination",()=>{
 const hit={category:"doorFrame",distance:.15,groups:3,eligible:true};
 expect(chooseReference([hit],items("Floor","Walls"),null)).toBeNull();
 expect(chooseReference([hit],items("Door frame","Doors & frames"),null)).toBeNull();
 expect(chooseReference([hit],items("Door","Door frame"),null)?.name).toBe("Door frame");
 expect(chooseReference([{...hit,eligible:false}],items("Door frame"),null)).toBeNull();
 expect(visualChoices([{category:"overview",distance:.1,groups:3,eligible:true}],items("Walls"))[0]?.id).toBeNull();
});
test("visual and semantic disagreement must be reviewed",()=>{
 const h={category:"floor",distance:.1,groups:3,eligible:true};
 expect(chooseReference([h],items("Floor","Walls"),{id:"1",name:"Walls",score:.9,label:"wall",direct:true})).toBeNull();
});

import {sortRoomPhoto} from "../lib/guru-photo-match";
test("clear off-centre subject survives when centre crops only show material",()=>{
 const result=sortRoomPhoto([V("oven","full"),V("wood","centre"),V("metal","detail")],items("Oven","Worktop"));
 expect(result.match?.name).toBe("Oven");
 expect(result.candidates[0]?.name).toBe("Oven");
});
test("cropping isn't required for a clear intact photo",()=>{
 expect(sortRoomPhoto([V("window sill","full")],items("Door","Windows & sills")).match?.name).toBe("Windows & sills");
});
test("competing whole-frame subjects are not guessed",()=>{
 const result=sortRoomPhoto([V("oven","full"),V("hob","full",.91)],items("Oven","Hob"));
 expect(result.match).toBeNull();
 expect(result.candidates).toHaveLength(2);
});
test("whole image and conflicting close-ups go to review",()=>{
 expect(sortRoomPhoto([V("oven","full"),V("hob","centre"),V("hob","detail")],items("Oven","Hob")).match).toBeNull();
});
test("wide room photograph isn't assigned to a single visible item by default",()=>{
 expect(sortRoomPhoto([V("kitchen","full"),V("oven","full"),V("cabinet","centre",.50)],items("Oven","Kitchen Units")).match).toBeNull();
});
test("wide context plus corroborated focal detail can identify the intended item",()=>{
 expect(sortRoomPhoto([V("hallway","full"),V("floor","full"),V("door jamb","centre"),V("door frame","detail")],items("Floor","Door frame")).match?.name).toBe("Door frame");
});
