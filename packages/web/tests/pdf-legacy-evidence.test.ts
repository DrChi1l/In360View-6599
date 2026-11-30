import { expect,test } from "bun:test";
import { PDFDocument } from "pdf-lib";
import { buildReportPdf, type PdfReportData } from "../src/api/lib/pdf";
// The exporter accepts an injected object reader for isolated tests: no customer records or storage calls.
const now=new Date("2026-11-17T13:56:00Z");
const sample:PdfReportData={
 report:{id:"test-report",type:"check_in",status:"completed",reference:"CI-TEST",inspectionDate:now,clerkName:"Test clerk",clerkEmail:null,tenantPresent:false,weather:null,generalCondition:"good",generalCleanliness:"clean",maintenanceIssues:null,tenantObservations:null,summaryNotes:null,completedAt:now,lockedAt:null},
 property:{addressLine1:"1 Fictional Street",addressLine2:null,city:null,postcode:"",reference:null,propertyType:"Flat",furnishing:"Unfurnished",bedrooms:1,bathrooms:1,landlordName:null,landlordEmail:null,tenantName:null,tenantEmail:null,notes:null},
 rooms:[{id:"room",name:"Kitchen",condition:"good",cleanliness:"clean",notes:null,items:[{id:"item",name:"Walls",quantity:1,condition:null,cleanliness:null,description:null,notes:null,changeStatus:null,previousItemId:null}]}],
 photos:[{id:"photo",roomId:"room",itemId:"item",caption:"Synthetic missing image",storageKey:"fixture/missing.jpg",thumbKey:null,createdAt:now}],
 signatures:[{signerRole:"clerk",signerName:"Test clerk",signerEmail:null,statement:"Synthetic test",signedAt:now,storageKey:"fixture/missing.png"}],
 meters:[],keys:[],alarms:[],previousItems:{}
};
test("legacy missing image and signature do not abort export",async()=>{
 const bytes=await buildReportPdf(sample,async()=>null);
 expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(2);
});
