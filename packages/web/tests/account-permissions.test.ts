import {expect,test} from "bun:test";
import {allowedReportTypes,canIssueInvoices,canManageInvoice,canSelfChangeRole,ownsRecord,validPhotoObjectKey,chooseReportLogo,DEFAULT_REPORT_LOGO} from "../src/api/lib/domain";
for(const role of ["admin","clerk","agency","landlord"] as const){
 test(role+" permissions",()=>{
  const full=role==="admin"||role==="clerk";
  expect(allowedReportTypes(role)).toEqual(full?["check_in","check_out","mid_term"]:["mid_term"]);
  expect(canIssueInvoices(role)).toBe(full);
  expect(ownsRecord({id:"own",role},"own")).toBe(true);
  expect(ownsRecord({id:"own",role},"other")).toBe(role==="admin");
  expect(canManageInvoice(role,"own","other")).toBe(role==="admin");
  expect(canManageInvoice(role,"own","own")).toBe(full);
  expect(canSelfChangeRole(role,"admin")).toBe(role==="admin");
  expect(canSelfChangeRole(role,"clerk")).toBe(role==="clerk");
  expect(chooseReportLogo("default","company-logo")).toBe(DEFAULT_REPORT_LOGO);
 });
}
test("unknown role cannot create inventories or invoices",()=>{expect(allowedReportTypes(undefined)).toEqual(["mid_term"]);expect(canIssueInvoices(undefined)).toBe(false);expect(ownsRecord({id:"a"},null)).toBe(false);});
test("photo keys are confined to their specific property and report",()=>{
 expect(validPhotoObjectKey("a/properties/p/reports/r/ph_ab123.jpg","a","p","r")).toBe(true);
 expect(validPhotoObjectKey("a/properties/p/reports/r/ph_ab123_thumb.jpg","a","p","r")).toBe(true);
 expect(validPhotoObjectKey("b/properties/p/reports/r/ph_ab123.jpg","a","p","r")).toBe(false);
 expect(validPhotoObjectKey("a/properties/p/reports/other/ph_ab123.jpg","a","p","r")).toBe(false);
 expect(validPhotoObjectKey("a/properties/p/front/fr_ab123.jpg","a","p")).toBe(true);
 expect(validPhotoObjectKey("a/properties/other/front/fr_ab123.jpg","a","p")).toBe(false);
 expect(validPhotoObjectKey("a/properties/p/front/../fr_ab123.jpg","a","p")).toBe(false);
});
