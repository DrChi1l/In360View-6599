import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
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
