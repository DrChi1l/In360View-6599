import { expect, test } from "bun:test";
import { canIssueInvoices, canManageInvoice, isClerkInvoice } from "../src/api/lib/domain";
test("invoice issuers are admin and clerk only",()=>{
  expect(canIssueInvoices("admin")).toBe(true);
  expect(canIssueInvoices("clerk")).toBe(true);
  expect(canIssueInvoices("agency")).toBe(false);
  expect(canIssueInvoices("landlord")).toBe(false);
  expect(canIssueInvoices(undefined)).toBe(false);
});
test("clerks manage their own issued invoices only",()=>{
  expect(canManageInvoice("clerk","a","a")).toBe(true);
  expect(canManageInvoice("clerk","a","b")).toBe(false);
  expect(canManageInvoice("agency","a","a")).toBe(false);
  expect(canManageInvoice("landlord","a","a")).toBe(false);
  expect(canManageInvoice("admin","a","b")).toBe(false);
});
test("clerk invoices use a separate numbering series",()=>{
  expect(isClerkInvoice("CL-00001")).toBe(true);
  expect(isClerkInvoice("00001")).toBe(false);
});
