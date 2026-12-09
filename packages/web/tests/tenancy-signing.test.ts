import { describe, expect, it } from "bun:test";
import { createSigningInput, parties, signingIssues, snapshot, tenantAccess, tenantSignInput, ukDay } from "../src/shared/tenancy-signing";
import { exampleDraft } from "../src/web/lib/tenancy-draft";

const today = new Date("2026-12-09T11:00:00Z");
const token = "t".repeat(43), code = "c".repeat(22), hash = "a".repeat(64);
describe("tenancy signing contract",()=>{
 it("binds all named tenants and the full agreement text",()=>{
   const doc=snapshot(exampleDraft);
   expect(parties(exampleDraft).tenants).toEqual(["Alex Example","Jamie Example"]);
   expect(doc.rows.find(x=>x[0]==="Tenants")?.[1]).toBe(exampleDraft.tenants);
   expect(doc.sections).toHaveLength(8);
   expect(doc.consent).toContain("electronic signature");
   expect(signingIssues(exampleDraft,today)).toEqual([]);
 });
 it("rejects unsupported parties, annexes, backdating and ambiguous names",()=>{
   expect(signingIssues({...exampleDraft,landlord:"Morgan Sample\nOther Owner"},today)).toContain("Online signing currently supports one landlord.");
   expect(signingIssues({...exampleDraft,annexes:"Guarantor contract"},today).length).toBeGreaterThan(0);
   expect(signingIssues({...exampleDraft,moveIn:"2026-12-08"},today)).toContain("This flow cannot be used to backdate a tenancy.");
   expect(signingIssues({...exampleDraft,tenants:"Name Example\nNAME  EXAMPLE"},today).length).toBeGreaterThan(0);
 });
 it("expects independent strong secrets, an exact hash and affirmative consent",()=>{
   expect(tenantAccess.safeParse({token,code}).success).toBe(true);
   expect(tenantAccess.safeParse({token,code:"123456"}).success).toBe(false);
   expect(tenantSignInput.safeParse({token,code,name:"Alex Example",hash,accepted:true}).success).toBe(true);
   expect(tenantSignInput.safeParse({token,code,name:"Alex Example",hash,accepted:false}).success).toBe(false);
   expect(createSigningInput.safeParse({draft:exampleDraft,approved:false}).success).toBe(false);
 });
 it("appends optional clauses to the signed text without changing the core template",()=>{
   const original = snapshot(exampleDraft);
   const withTerms = {...exampleDraft, additionalTerms: " Keep the shared hallway clear.\n\n Follow the communal recycling instructions. "};
   expect(snapshot(withTerms).sections).toEqual([...original.sections, {
     title: "Additional property-specific clauses",
     paragraphs: ["Keep the shared hallway clear.", "Follow the communal recycling instructions."],
   }]);
   expect(snapshot({...exampleDraft, additionalTerms: undefined})).toEqual(original);
   expect(createSigningInput.safeParse({draft:withTerms,approved:true}).success).toBe(true);
   expect(createSigningInput.safeParse({draft:{...exampleDraft,additionalTerms:"a".repeat(2001)},approved:true}).success).toBe(false);
 });
 it("uses UK calendar dates at the BST boundary",()=>{
   expect(ukDay(new Date("2027-06-10T23:30:00Z"))).toBe("2027-06-11");
 });
});
