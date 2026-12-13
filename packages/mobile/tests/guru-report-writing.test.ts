import {expect,test} from "bun:test";
import {draftGuruObservation,addGuruObservation,rewriteGuruObservation} from "../lib/guru-report-writing";

test("draft uses verified room details and drops unrelated, duplicate or unknown choices",()=>{
 expect(draftGuruObservation({name:"Oven",condition:"fair",cleanliness:"generally_clean",confirmed:["Food residue","Food residue","Split sealant","Broken thermostat"]})).toBe("Condition: fair. Cleanliness: generally clean.\nFood residue.");
});
test("doesn't turn blank/not applicable or unknown into a finding",()=>{
 expect(draftGuruObservation({name:"Kitchen",condition:"na",cleanliness:"__proto__"})).toBe("");
 expect(draftGuruObservation({name:"Tap",confirmed:["Limescale on tap"]})).toBe("Limescale on tap.");
});
test("preserves existing notes in full and avoids duplicate appended lines",()=>{
 const original="  2 scuffs by the door.\nFOOD   RESIDUE. ";
 expect(addGuruObservation(original,"Condition: fair.\nFood residue.")).toBe(original+"\nCondition: fair.");
 expect(addGuruObservation(original,"Food residue.")).toBe(original);
});
test("improves wording without changing numbers, qualifiers, or negation",()=>{
 expect(rewriteGuruObservation("light scuffs by the door w/ no cracks seen\nno leak seen; not tested\n2 chips, approx. 4 mm each")).toBe("Light scuffs by the door with no cracks seen.\nNo leak seen; not tested.\n2 chips, approx. 4 mm each.");
 expect(rewriteGuruObservation("tap w/o handle")).toBe("Tap without handle.");
});
test("leaves references, readings, codes and literal wording untouched",()=>{
 const details='  Meter reading: 00123.4\r\nwall Ref: AB123\nwindow model: xyz\npaint “Silver Mist”\nsee https://example.com/file\n42.1';
 expect(rewriteGuruObservation(details)).toBe(details);
});
test("rewriting is idempotent and retains line separators",()=>{
 const raw="minor scuffs\r\n\r\nno clear mark";
 const edited=rewriteGuruObservation(raw);
 expect(edited).toBe("Minor scuffs.\r\n\r\nNo clear mark.");
 expect(rewriteGuruObservation(edited)).toBe(edited);
});
