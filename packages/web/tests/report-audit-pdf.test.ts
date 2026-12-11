import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { buildReportAuditPDF } from "../src/api/lib/report-audit-pdf";

test("generates a separate, readable audit PDF from synthetic metadata",async()=>{
 const at=new Date("2026-12-10T11:30:00Z");
 const result=await buildReportAuditPDF({reference:"DEMO-100",address:"10 Example Court, București",status:"Finalised",events:[{at,label:"Signature recorded",detail:"Tenant: Ana Țepeș"}],exportedAt:at});
 const doc=await PDFDocument.load(result);
 assert.equal(doc.getTitle(),"In360View - Inspection Audit Trail");
 assert.equal(doc.getPageCount(),1);
});
test("long timelines paginate and long values do not break export",async()=>{
 const at=new Date("2026-12-10T11:30:00Z");
 const result=await buildReportAuditPDF({reference:"DEMO-101",address:"10 Example Court",status:"Finalised",events:Array.from({length:120},(_,i)=>({at:new Date(+at+i*60000),label:"Event "+i,detail:"ref".repeat(160)})),exportedAt:at});
 assert.ok((await PDFDocument.load(result)).getPageCount()>2);
});

test("embeds the brand mark on every page including a continued event", async () => {
  const at = new Date("2026-12-10T11:30:00Z");
  const bytes = await buildReportAuditPDF({
    reference: "DEMO-BRANDED", address: "10 Example Court", status: "Draft", exportedAt: at,
    events: [{ at, label: "Detail carried over", detail: "Synthetic audit detail. ".repeat(300) }],
  });
  const pages = (await PDFDocument.load(bytes)).getPages();
  assert.ok(pages.length > 1);
  for (const page of pages) {
    const xObjects = page.node.Resources()?.lookup(PDFName.of("XObject"), PDFDict);
    assert.ok(xObjects?.keys().some(key => {
      const object = xObjects.lookup(key);
      return object instanceof PDFRawStream && object.dict.get(PDFName.of("Subtype"))?.toString() === "/Image";
    }));
  }
});
