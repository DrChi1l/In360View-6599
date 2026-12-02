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
