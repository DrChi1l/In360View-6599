import {expect,test} from "bun:test";
import {moveInPackRules as rules,moveInPackRulesReviewed} from "../src/web/lib/move-in-pack-rules";
test("deadlines are grouped by the legal event, not a single move-in date",()=>{
  expect(rules.filter(r=>r.group==="agreement").map(r=>r.id)).toEqual(["terms","epc"]);
  expect(rules.filter(r=>r.group==="occupation").map(r=>r.id)).toEqual(["gas","electrical"]);
  expect(rules.filter(r=>r.group==="deposit").map(r=>r.id)).toEqual(["deposit-evidence","deposit-info"]);
  expect(rules.find(r=>r.id==="epc")?.deadline).toContain("earliest opportunity");
  expect(rules.find(r=>r.id==="deposit-evidence")?.deadline).toContain("day one");
});
test("third-party documents accept originals and do not claim in-app issuance",()=>{
  for(const id of ["epc","gas","electrical","deposit-evidence"]){
    const rule=rules.find(r=>r.id===id);
    expect(rule?.upload).toBe(true);
    expect(rule?.issuer).not.toMatch(/in360view|landlord or authorised agent/i);
  }
});
test("legacy information stays out of the new-tenancy upload flow",()=>{
  expect(rules.find(r=>r.id==="legacy")).toMatchObject({group:"other",upload:false});
  expect(rules.some(r=>r.title==="How to Rent")).toBe(false);
  expect(new Set(rules.map(r=>r.id)).size).toBe(rules.length);
  expect(rules.every(r=>new URL(r.sourceUrl).hostname.endsWith(".gov.uk"))).toBe(true);
  expect(moveInPackRulesReviewed).toBe("2026-12-09");
});
