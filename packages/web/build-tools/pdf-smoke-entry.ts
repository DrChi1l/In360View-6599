import assert from "node:assert/strict";
import { PNG } from "pngjs";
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
const png = new PNG({width:32,height:24});
for(let i=0;i<png.data.length;i+=4){png.data[i]=60;png.data[i+1]=110;png.data[i+2]=160;png.data[i+3]=255;}
const image = PNG.sync.write(png);
const reader = async (key:string) => key.endsWith("available.png") ? image : null;
for(const type of ["check_in","check_out","mid_term","inventory_only"]) {
 const data = {...sample,report:{...sample.report,type},property:{...sample.property,frontPhotoKey:"fixture/available.png"},logoBytes:image,customLogo:true};
 const bytes=await buildReportPdf(data,reader);
 assert((await PDFDocument.load(bytes)).getPageCount() >= 2);
 console.log("PDF smoke test passed:",type,bytes.length);
}

const reviewed:PdfReportData={...sample,report:{...sample.report,status:"signed",lockedAt:now},logoBytes:image,signatures:[{...sample.signatures[0],storageKey:"fixture/available.png"},{signerRole:"tenant",signerName:"Test tenant",signerEmail:null,statement:"Reviewed with observations",signedAt:now,storageKey:"fixture/available.png"}],tenantReview:{shareId:"fixture",sentTo:null,sentAt:null,snapshotHash:"synthetic",submittedAt:now.toISOString(),status:"submitted",name:"Test tenant",approval:"with_observations",declaration:"Reviewed with observations",signatureKey:"fixture/available.png",groups:[{key:"item:item",label:"Kitchen — Walls",comments:["Synthetic observation"],photos:[],history:[{key:"item:item",decision:"accepted",comment:"Verified",reviewer:"Test clerk",at:now.toISOString()}]}],finalRecord:null},finalReview:true};
const finalBytes=await buildReportPdf(reviewed,reader);
assert((await PDFDocument.load(finalBytes)).getPageCount()>=1);
console.log("PDF smoke test passed: combined clerk and tenant review",finalBytes.length);

// Missing-photo and tall-photo covers must remain renderable, including mid-term.
const tall=new PNG({width:24,height:48});tall.data.fill(255);
for(const type of ["check_in","check_out","mid_term","inventory_only"]){
 for(const hasPhoto of [true,false]){
  const data={...sample,report:{...sample.report,type},property:{...sample.property,frontPhotoKey:hasPhoto?"fixture/tall.png":null,addressLine1:"123 Fictional Avenue",addressLine2:"Second Floor, Building A",city:"High Wycombe",postcode:"HP00 0AA"},logoBytes:image};
  const bytes=await buildReportPdf(data,async key=>key.endsWith("tall.png")?PNG.sync.write(tall):null);
  assert((await PDFDocument.load(bytes)).getPageCount()>=2);
 }
 console.log("Cover smoke test passed:",type,"portrait and absent photo");
}

const unsignedMid={...sample,report:{...sample.report,type:"mid_term",status:"completed"},signatures:[],photos:[]};
assert((await PDFDocument.load(await buildReportPdf(unsignedMid,reader))).getPageCount()>=2);
const clerkCopy={...sample,signatures:[{...sample.signatures[0],storageKey:"fixture/available.png"}],clerkCopy:true,strictSignatures:true};
assert((await PDFDocument.load(await buildReportPdf(clerkCopy,reader))).getPageCount()>=2);

// The new mid-term cover must render independently of signature and photo availability.
for(const front of [null,"fixture/available.png"]){const data={...unsignedMid,report:{...unsignedMid.report,clerkName:"Example Inspection Company / Example Clerk"},property:{...unsignedMid.property,addressLine1:"Example property",addressLine2:"Second floor, apartment 123",city:"London",postcode:"W1 0AA",frontPhotoKey:front},logoBytes:image,customLogo:true};const bytes=await buildReportPdf(data,reader);assert((await PDFDocument.load(bytes)).getPageCount()>=2);console.log("Mid-term faded cover rendered",front?"with photo":"without photo",bytes.length);}

// User-provided Unicode, including names and unsupported emoji, must not break export.
for(const type of ["check_in","check_out","mid_term","inventory_only"]){const data={...unsignedMid,report:{...unsignedMid.report,type,clerkName:"Ștefan 李",summaryNotes:"Inspection complete ✅"},property:{...unsignedMid.property,addressLine1:"1 Șoseaua 李"},rooms:[{...sample.rooms[0],name:"Kitchen 🔧",notes:"Wall mark ✅"}]};assert((await PDFDocument.load(await buildReportPdf(data,reader))).getPageCount()>=2);console.log("Unicode PDF smoke passed",type);}

const standalone={...sample,report:{...sample.report,type:"inventory_only",status:"signed",lockedAt:now},signatures:[{...sample.signatures[0],storageKey:"fixture/available.png"}],strictSignatures:true};const standalonePdf=await PDFDocument.load(await buildReportPdf(standalone,reader));assert(standalonePdf.getPageCount()>=2);assert(standalonePdf.getTitle()?.startsWith("Inventory Only"));console.log("Standalone inventory final PDF passed with clerk signature only");
