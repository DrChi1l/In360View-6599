import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { buildReportPdf, type PdfReportData } from "../src/api/lib/pdf";
import type { ReportTemplateConfig } from "../src/shared/report-template";

// Provide a fictional, landscape house image and the standard brand artwork.
const [coverPath, logoPath, out] = process.argv.slice(2);
assert(coverPath && logoPath && out, "Usage: bun report-template-proofs.ts fictional-house.jpg logo.png output-directory");
const cover=await sharp(await readFile(coverPath)).rotate().jpeg({quality:90}).toBuffer();
const logo=await readFile(logoPath);
await mkdir(out,{recursive:true});
const base:PdfReportData={
 illustratedSample:true,
 report:{id:"example-check-in",type:"check_in",status:"draft",reference:"CI-SAMPLE-001",inspectionDate:new Date("2026-01-12T10:00:00Z"),clerkName:"Example Inventories",clerkEmail:null,tenantPresent:false,weather:null,generalCondition:"good",generalCleanliness:"generally_clean",maintenanceIssues:null,tenantObservations:null,summaryNotes:"Fictional layout sample.",completedAt:null,lockedAt:null},
 property:{addressLine1:"Flat 2, Example Court",addressLine2:"24 Orchard Lane",city:"London",postcode:"",reference:null,propertyType:"Flat",furnishing:"Unfurnished",bedrooms:1,bathrooms:1,frontPhotoKey:"example/cover.jpg",landlordName:null,landlordEmail:null,tenantName:null,tenantEmail:null,notes:null},
 rooms:[{id:"kitchen",name:"Kitchen",notes:"One faint mark beside the sink.",condition:"good",cleanliness:"generally_clean",items:[]}],
 photos:[],signatures:[],meters:[],keys:[],logoBytes:logo,brandLogoBytes:logo,
 keyFindings:[{roomId:"kitchen",text:"Faint mark beside the sink."}],
};
const evidence = [
 ["012","hall","door","Entrance overview"],
 ["016","living","floor","Living room overview"],
 ["017","living","floor","Living room window and adjacent finishes"],
 ["020","kitchen","sink","Kitchen worktop and sink"],
 ["025","bedroom","carpet","Bedroom carpet detail"],
 ["029","bath","basin","Bath and basin overview"],
] as const;
base.rooms=[
 ["hall","Entrance / Hallway","door","Door and frame","Faint scuff on lower door frame. Latch operated during entry."],
 ["living","Living Room","floor","Flooring and visible finishes","Oak-effect flooring clear of loose debris. Furniture was not moved."],
 ["kitchen","Kitchen","sink","Sink and worktop","Faint mark beside the sink. Appliance operation was not checked."],
 ["bedroom","Bedroom 1","carpet","Carpet","Visible carpet vacuumed. No obvious marks on accessible areas."],
 ["bath","Bathroom","basin","Bath and basin","Visible fittings clean. Drainage and operation were not tested."],
].map(([id,name,itemId,itemName,notes])=>({id,name,notes:null,condition:"good",cleanliness:"generally_clean",items:[{id:itemId,name:itemName,quantity:1,condition:"good",cleanliness:"generally_clean",description:null,notes,changeStatus:null,previousItemId:null}]}));
const media=new Map<string,Uint8Array>([["example/cover.jpg",cover]]);
for(const [n,roomId,itemId,caption] of evidence){
 const storageKey="example/evidence-"+n+".jpg";
 media.set(storageKey,await readFile(join(out,"photo-"+n+".jpg")));
 base.photos.push({id:"photo-"+n,roomId,itemId,caption,createdAt:base.report.inspectionDate,storageKey,thumbKey:null});
}
const picks:Array<[ReportTemplateConfig["preset"],ReportTemplateConfig["font"],string]>= [
 ["signature","serif","#856B47"],["editorial","serif","#214F43"],["split","sans","#23567C"],["ledger","serif","#B4834B"],["panorama","sans","#543B97"]
];
const combined=await PDFDocument.create();
const get=async (key:string)=>media.get(key)??null;
for(const [preset,font,accent] of picks){
 const reportTemplate:ReportTemplateConfig={preset,font,accent,photoFit:preset==="editorial"||preset==="panorama"||preset==="split"?"cover":"contain",title:"",showCoverPhoto:true};
 const rendered=await PDFDocument.load(await buildReportPdf({...base,reportTemplate},get));
 assert(rendered.getPageCount()>2,"Full report body must remain intact");
 const [page]=await combined.copyPages(rendered,[0]);combined.addPage(page);
 if(preset==="signature") await writeFile(join(out,"In360View - Example Full Report.pdf"),await rendered.save());
}
combined.setTitle("In360View | Five Report Cover Designs");
await writeFile(join(out,"In360View - Five Report Covers.pdf"),await combined.save());
