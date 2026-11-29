import { expect, test } from "bun:test";
import { PDFDocument } from "pdf-lib";
import { loadLogoBytes, loadLogoLightBytes } from "../src/api/lib/brand";
import { buildInvoicePdf } from "../src/api/lib/invoice-pdf";
import { midTermOnlyRole, canSelfChangeRole, chooseReportLogo, customReportLogoKey, DEFAULT_REPORT_LOGO } from "../src/api/lib/domain";
test("default logos load as embeddable PNGs", async () => {
 const doc = await PDFDocument.create();
 for (const bytes of [await loadLogoBytes(), await loadLogoLightBytes()]) {
   expect(bytes).not.toBeNull();
   const image = await doc.embedPng(bytes!);
   expect(image.width).toBeGreaterThan(0);
   expect(image.height).toBeGreaterThan(0);
 }
});
test("invoice can be generated with the real logo", async () => {
 const bytes = await buildInvoicePdf({ number:"TEST", clientName:"Fictional client", clientAddress:null, issueDate:new Date("2026-01-01"), lines:[{description:"Test",rate:1,qty:1}], total:1,paymentInfo:[],logoBytes:await loadLogoBytes() });
 expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
});
test("manual inspection creation policy", () => {
 expect(midTermOnlyRole("clerk")).toBe(false);
 expect(midTermOnlyRole("landlord")).toBe(true);
 expect(midTermOnlyRole("admin")).toBe(false);
 expect(midTermOnlyRole("agency")).toBe(true);
 expect(midTermOnlyRole(undefined)).toBe(true);
});

test("restricted profiles cannot self-promote to clerk or admin", () => {
 expect(canSelfChangeRole("agency","clerk")).toBe(false);
 expect(canSelfChangeRole("landlord","clerk")).toBe(false);
 expect(canSelfChangeRole("landlord","admin")).toBe(false);
 expect(canSelfChangeRole("clerk","clerk")).toBe(true);
});
test("report branding snapshots saved, explicit default and per-report custom logos",()=>{
 expect(chooseReportLogo("saved","branding/a.png")).toBe("branding/a.png");
 expect(chooseReportLogo("default","branding/a.png")).toBe(DEFAULT_REPORT_LOGO);
 expect(chooseReportLogo("saved",null)).toBe(DEFAULT_REPORT_LOGO);
 expect(chooseReportLogo("custom","branding/a.png","branding/b.png")).toBe("branding/b.png");
 expect(()=>chooseReportLogo("custom",null)).toThrow();
 expect(customReportLogoKey(DEFAULT_REPORT_LOGO)).toBeNull();
});
