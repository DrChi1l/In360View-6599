import { describe, expect, it } from "bun:test";
import { blankDraft, draftIssues, exampleDraft, poundsToPence } from "../src/web/lib/tenancy-draft";

describe("tenancy agreement draft", () => {
 it("requires the landlord to enter data and confirm the eligible scope", () => {
   expect(draftIssues(blankDraft).length).toBeGreaterThan(2);
   expect(draftIssues(exampleDraft)).toEqual([]);
 });
 it("does not silently round money or accept scientific notation", () => {
   expect(poundsToPence("1200.05")).toBe(120005);
   expect(poundsToPence("1200.001")).toBeNull();
   expect(poundsToPence("1e3")).toBeNull();
 });
 it("checks deposit caps in pence", () => {
   expect(draftIssues({...exampleDraft, rent:"1300", deposit:"1500"})).toEqual([]);
   expect(draftIssues({...exampleDraft, rent:"1300", deposit:"1500.01"})).toContain("That deposit exceeds the standard tenancy deposit cap.");
   expect(draftIssues({...exampleDraft, rent:"5200", deposit:"7200"})).toEqual([]);
   expect(draftIssues({...exampleDraft, rent:"5200", deposit:"7200.01"})).toContain("That deposit exceeds the standard tenancy deposit cap.");
 });
 it("rejects invalid dates and monthly dates absent in some months", () => {
   expect(draftIssues({...exampleDraft, moveIn:"2027-02-29"})).not.toEqual([]);
   expect(draftIssues({...exampleDraft, moveIn:"2027-03-31"})).not.toEqual([]);
 });
});
