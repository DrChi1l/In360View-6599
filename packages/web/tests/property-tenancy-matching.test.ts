import { describe, expect, test } from "bun:test";
import { matchTenancy, reportTenantContacts, tenancyOccupants, validTenancyStart } from "../src/api/lib/property-tenancy-matching";

describe("property tenancy grouping", () => {
  test("matches full names regardless of case, whitespace, occupant ordering, or repeated names", () => {
    expect(tenancyOccupants("  JaNE  Smith   \n Émile Jones \n Jane Smith  ").key)
      .toBe(tenancyOccupants("e\u0301mile jones & Jane Smith").key);
    expect(tenancyOccupants("Jane Smith, Émile Jones").key).not.toBe(tenancyOccupants("Jane Smith").key);
    expect(tenancyOccupants(" , ; ").display).toBe("");
  });
  test("reuses undated and same-start households, but allows genuinely distinct dates", () => {
    const a = { id: "one", startDate: "2026-12-08" };
    const b = { id: "two", startDate: null };
    expect(matchTenancy([a], null)).toEqual({kind:"reuse",row:a});
    expect(matchTenancy([a], a.startDate)).toEqual({kind:"reuse",row:a});
    expect(matchTenancy([b], a.startDate)).toEqual({kind:"date_existing",row:b});
    expect(matchTenancy([a], "2027-01-01")).toEqual({kind:"create"});
    expect(matchTenancy([a,{id:"three",startDate:"2027-01-01"}], null)).toEqual({kind:"ambiguous"});
  });
  test("validates actual calendar dates", () => {
    expect(validTenancyStart("2028-02-29")).toBe(true);
    for (const invalid of ["2027-02-29","2026-04-31","2026-1-02","0001-01-01"]) expect(validTenancyStart(invalid)).toBe(false);
  });
  test("a linked report uses its own contacts and never falls back to a different property tenant email", () => {
    const property = { tenantName:"Different Tenant",tenantEmail:"different@example.test" };
    expect(reportTenantContacts({tenancyId:"tnc_example",tenancyTenantName:"Original Tenant",tenancyTenantEmail:null},property))
      .toEqual({tenantName:"Original Tenant",tenantEmail:null});
    expect(reportTenantContacts({tenancyId:null,tenancyTenantName:null,tenancyTenantEmail:null},property)).toEqual(property);
  });
});
