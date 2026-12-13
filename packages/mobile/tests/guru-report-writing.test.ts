import {expect,test} from "bun:test";
import {draftGuruObservation,draftGuruReportComment,addGuruObservation,rewriteGuruObservation} from "../lib/guru-report-writing";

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

test("fixes explicit singular and plural mistakes without guessing or moving a finding",()=>{
 expect(rewriteGuruObservation("there is two scuffs near the hinge")).toBe("There are two scuffs near the hinge.");
 expect(rewriteGuruObservation("there are a scratch on the door")).toBe("There is a scratch on the door.");
 expect(rewriteGuruObservation("there is no visible stain")).toBe("There is no visible stain.");
 expect(rewriteGuruObservation("there is 1.5 cm of clearance")).toBe("There is 1.5 cm of clearance.");
});
test("issues-only notes require a selected observation and add no ratings",()=>{
 expect(draftGuruObservation({name:"Front door & security",confirmed:[]})).toBe("");
 const note=draftGuruObservation({name:"Front door & security",confirmed:["Scuff marks","Loose handle"]});
 expect(note).toBe("Scuff marks; loose handle.");
 expect(note).not.toContain("Condition:");
});

test("one-page Smart Fill matches concise inspection wording without inventing findings",()=>{
 expect(draftGuruReportComment({name:"Front door & security",condition:"good",cleanliness:"generally_clean",confirmed:["Scuff marks","Scuff marks","Loose handle","Hinge repaired"]})).toBe("In good condition. Generally clean on inspection. Scuff marks. Loose handle.");
 expect(draftGuruReportComment({name:"Front door & security",condition:"damaged",cleanliness:"na"})).toBe("Damage noted.");
 expect(draftGuruReportComment({name:"Tap",condition:"na",cleanliness:"na"})).toBe("");
 expect(draftGuruReportComment({name:"Tap",confirmed:["Limescale on tap"]})).toBe("Limescale on tap.");
});
