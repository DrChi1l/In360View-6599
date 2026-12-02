import {test,expect} from "bun:test";
import {suggestPhotoItem} from "../lib/guru-photo-match";
const items=[{id:"oven",name:"Oven"},{id:"hob",name:"Hob"},{id:"window",name:"Windows & sills"}];
test("specific confident object maps to existing item",()=>expect(suggestPhotoItem([{label:"cooktop",confidence:.94}],items)?.id).toBe("hob"));
test("unknown and low-confidence stay unassigned",()=>{expect(suggestPhotoItem([{label:"room",confidence:.99}],items)).toBeNull();expect(suggestPhotoItem([{label:"oven",confidence:.45}],items)).toBeNull();});
test("competing objects need review",()=>expect(suggestPhotoItem([{label:"oven",confidence:.94},{label:"hob",confidence:.88}],items)).toBeNull());
test("ambiguous entries stay unassigned",()=>expect(suggestPhotoItem([{label:"chair",confidence:.99}],[{id:"1",name:"Dining chairs"},{id:"2",name:"Chair"}])).toBeNull());
