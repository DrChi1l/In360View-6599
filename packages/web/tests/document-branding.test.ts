import { expect, test } from "bun:test";
import { PDFDocument } from "pdf-lib";
import { loadLogoBytes, loadLogoLightBytes } from "../src/api/lib/brand";
import { buildInvoicePdf } from "../src/api/lib/invoice-pdf";
import { midTermOnlyRole, canSelfChangeRole, chooseReportLogo, customReportLogoKey, DEFAULT_REPORT_LOGO, resolveReportBranding, reportPdfBrandingCurrent } from "../src/api/lib/domain";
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

test("unsigned check-in and check-out follow updated account branding",()=>{
 for(const type of ["check_in","check_out"]){
  const report={type,reportLogo:DEFAULT_REPORT_LOGO,lockedAt:null};
  expect(resolveReportBranding(report,"branding/new.png")).toBe("branding/new.png");
  expect(resolveReportBranding({...report,reportLogo:"branding/old.png"},"branding/new.png")).toBe("branding/new.png");
 }
});
test("mid-term selections and locked reports retain branding",()=>{
 expect(resolveReportBranding({type:"mid_term",reportLogo:DEFAULT_REPORT_LOGO,lockedAt:null},"branding/new.png")).toBe(DEFAULT_REPORT_LOGO);
 expect(resolveReportBranding({type:"mid_term",reportLogo:"branding/custom.png",lockedAt:null},"branding/new.png")).toBe("branding/custom.png");
 expect(resolveReportBranding({type:"check_in",reportLogo:"branding/old.png",lockedAt:new Date()},"branding/new.png")).toBe("branding/old.png");
});
test("outdated unsigned PDFs are not offered after logo changes",()=>{
 const report={reportLogo:"branding/old.png",lockedAt:null,pdfKey:"reports/branding-v10/example.pdf"};
 expect(reportPdfBrandingCurrent(report,"branding/new.png")).toBe(false);
 expect(reportPdfBrandingCurrent(report,"branding/old.png")).toBe(true);
 expect(reportPdfBrandingCurrent({...report,pdfKey:"reports/branding-v7/example.pdf"},"branding/old.png")).toBe(false);
 expect(reportPdfBrandingCurrent({...report,lockedAt:new Date()},"branding/new.png")).toBe(true);
});

test("mid-term evidence revision prevents reuse of older drafts and locked PDFs",()=>{const report={type:"mid_term",reportLogo:DEFAULT_REPORT_LOGO,lockedAt:null,pdfKey:"reports/mid-term-square/branding-v8/example.pdf"};expect(reportPdfBrandingCurrent(report,DEFAULT_REPORT_LOGO)).toBe(false);expect(reportPdfBrandingCurrent({...report,pdfKey:"reports/mid-term-fade/branding-v10/example.pdf",lockedAt:new Date()},DEFAULT_REPORT_LOGO)).toBe(false);expect(reportPdfBrandingCurrent({...report,pdfKey:"reports/mid-term-fade/branding-v10/complete-evidence-v1/example.pdf",lockedAt:new Date()},DEFAULT_REPORT_LOGO)).toBe(true);});

test("invoice PDF supports approved rates and long multi-page invoices",async()=>{const lines=Array.from({length:30},(_,i)=>({description:"Inventory Only — 123 Example Avenue, London "+i,rate:115,qty:1}));const bytes=await buildInvoicePdf({number:"TEST-INV",clientName:"Example agency",clientAddress:"123 Example Road, London",issueDate:new Date("2026-12-03"),lines,total:3450,paymentInfo:["Example payment details"],logoBytes:await loadLogoBytes()});const doc=await PDFDocument.load(bytes);expect(doc.getPageCount()).toBeGreaterThan(1);expect(doc.getTitle()).toBe("Invoice TEST-INV");});


test("enlarged invoice branding and manual billing details fit a short invoice",async()=>{const bytes=await buildInvoicePdf({number:"MANUAL",clientName:"Example Independent Property Management Limited",clientAddress:"123 Example Street\nSuite 12\nHigh Wycombe\nHP00 0AA",issueDate:new Date("2026-12-06"),lines:[{description:"Inspection",rate:125,qty:1}],total:125,paymentInfo:["Example payment details"],logoBytes:await loadLogoBytes()});const doc=await PDFDocument.load(bytes);expect(doc.getPageCount()).toBe(1);expect(doc.getTitle()).toBe("Invoice MANUAL");});

import { CHECK_IN_PDF_FOLDER, CHECK_OUT_PDF_FOLDER, INVENTORY_ONLY_PDF_FOLDER, MID_TERM_SIGNATURE_WHITE_PDF_FOLDER, LEGACY_MID_TERM_SIGNATURE_WHITE_PDF_FOLDER, PREVIOUS_MID_TERM_SIGNATURE_WHITE_PDF_FOLDER, COMPLETE_MID_TERM_PDF_FOLDER, reportPdfLayoutFolder } from "../src/api/lib/domain";
import { recordedCheckInFindings } from "../src/api/lib/check-in-findings";
test("only unsigned exports adopt new layout cache folders",()=>{
 const key=(folder:string)=>"properties/demo/reports/demo/"+folder+"example.pdf";
 for(const [type,legacy,fresh] of [
  ["check_in","branding-v10/",CHECK_IN_PDF_FOLDER],
  ["check_in","check-in-signature-white-v2/",CHECK_IN_PDF_FOLDER],
  ["check_in","check-in-signature-white-v3/",CHECK_IN_PDF_FOLDER],
  ["check_out","branding-v10/",CHECK_OUT_PDF_FOLDER],
  ["inventory_only","inventory-signature-white-v1/",INVENTORY_ONLY_PDF_FOLDER],
  ["inventory_only","branding-v10/",INVENTORY_ONLY_PDF_FOLDER],
  ["mid_term",COMPLETE_MID_TERM_PDF_FOLDER,MID_TERM_SIGNATURE_WHITE_PDF_FOLDER],
  ["mid_term",LEGACY_MID_TERM_SIGNATURE_WHITE_PDF_FOLDER,MID_TERM_SIGNATURE_WHITE_PDF_FOLDER],
  ["mid_term",PREVIOUS_MID_TERM_SIGNATURE_WHITE_PDF_FOLDER,MID_TERM_SIGNATURE_WHITE_PDF_FOLDER],
 ]) {
  const report={type,reportLogo:DEFAULT_REPORT_LOGO,lockedAt:null,pdfKey:key(legacy)};
  expect(reportPdfLayoutFolder(type)).toBe(fresh);
  expect(reportPdfBrandingCurrent(report,DEFAULT_REPORT_LOGO)).toBe(false);
  expect(reportPdfBrandingCurrent({...report,lockedAt:new Date()},DEFAULT_REPORT_LOGO)).toBe(true);
  expect(reportPdfBrandingCurrent({...report,pdfKey:key(fresh)},DEFAULT_REPORT_LOGO)).toBe(true);
 }
 expect(reportPdfLayoutFolder("inventory_only")).toBe(INVENTORY_ONLY_PDF_FOLDER);
});
test("check-in findings are short, explicitly rated inspection notes only",()=>{
 const good={name:"Window",condition:"good",notes:"A faint mark."};
 const damage={name:"Worktop",condition:"damaged",notes:"Scored edge by sink."};
 const result=recordedCheckInFindings([
  {id:"kitchen",items:[good,damage,{...damage},{name:"Walls",condition:"poor",notes:" "}]},
  {id:"bathroom",cleanliness:"poor",notes:"Residue along tile grout.",items:[]},
  {id:"hall",items:[{name:"Floor",condition:"poor",notes:"Deep scratches."},{name:"Door",condition:"damaged",notes:"Loose hinge."}]},
 ]);
 expect(result).toEqual([{roomId:"kitchen",text:"Worktop: Scored edge by sink."},{roomId:"bathroom",text:"Residue along tile grout."},{roomId:"hall",text:"Floor: Deep scratches."}]);
 expect(recordedCheckInFindings([{id:"kitchen",items:[good]}])).toEqual([]);
 const longNote="Marks recorded along the worktop. ".repeat(9);
 const [excerpt]=recordedCheckInFindings([{id:"kitchen",notes:longNote,condition:"poor",items:[]}]);
 expect(excerpt.text.length).toBeLessThanOrEqual(180);
 expect(longNote.startsWith(excerpt.text.slice(0,-1))).toBe(true);
 expect(excerpt.text.endsWith("…")).toBe(true);
});
