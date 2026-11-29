import { expect, test } from "bun:test";
import { PDFDocument } from "pdf-lib";
import { loadLogoBytes, loadLogoLightBytes } from "../src/api/lib/brand";
import { buildInvoicePdf } from "../src/api/lib/invoice-pdf";
import { midTermOnlyRole } from "../src/api/lib/domain";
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
 expect(midTermOnlyRole("clerk")).toBe(true);
 expect(midTermOnlyRole("landlord")).toBe(true);
 expect(midTermOnlyRole("admin")).toBe(false);
 expect(midTermOnlyRole("agency")).toBe(false);
});
