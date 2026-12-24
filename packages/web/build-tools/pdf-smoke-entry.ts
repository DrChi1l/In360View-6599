import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { PDFDocument, PDFName, PDFDict, PDFString, PDFArray, PDFNumber, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { buildReportPdf, IncompletePdfEvidence, type PdfReportData } from "../src/api/lib/pdf";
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

// The rendered evidence caption must use the original time or explicitly
// say it is unavailable, never the later upload time on a legacy record.
for (const type of ["check_in","check_out","mid_term","inventory_only"]) {
 const photo={...sample.photos[0],storageKey:"fixture/available.png",caption:"Original photo",captureTime:"2026-07-04T09:08:57.000Z",createdAt:new Date("2026-12-19T18:41:00Z")};
 const legacy={...photo,id:"legacy",caption:"Legacy photo",captureTime:null};
 const bytes=await buildReportPdf({...sample,report:{...sample.report,type},photos:[photo,legacy],logoBytes:image},reader);
 const pdf=await PDFDocument.load(bytes);
 const seen=pdf.context.enumerateIndirectObjects().flatMap(([_,obj])=>{
  if(!(obj instanceof PDFRawStream)||obj.dict.has(PDFName.of("Subtype"))||obj.dict.has(PDFName.of("Length1")))return [];
  try {
   const operators=Buffer.from(decodePDFRawStream(obj).decode()).toString("latin1");
   return Array.from(operators.matchAll(/<([0-9a-f]+)> Tj/gi),m=>Buffer.from(m[1],"hex").toString("latin1"));
  }catch{return [];}
 }).join(" ");
 assert(seen.includes("Taken 04/07/2026, 10:08"),"Missing original capture time in "+type);
 assert(seen.includes("Capture time unavailable"),"Missing unknown-time label in "+type);
 assert(!seen.includes("18:41"),"Upload time leaked into evidence caption in "+type);
 console.log("Capture timestamp smoke passed:",type);
}

const reviewed:PdfReportData={...sample,report:{...sample.report,status:"signed",lockedAt:now},logoBytes:image,signatures:[{...sample.signatures[0],storageKey:"fixture/available.png"},{signerRole:"tenant",signerName:"Test tenant",signerEmail:null,statement:"Reviewed with observations",signedAt:now,storageKey:"fixture/available.png"}],tenantReview:{shareId:"fixture",sentTo:null,sentAt:null,snapshotHash:"synthetic",submittedAt:now.toISOString(),status:"submitted",name:"Test tenant",approval:"with_observations",declaration:"Reviewed with observations",signatureKey:"fixture/available.png",groups:[{key:"item:item",label:"Kitchen — Walls",comments:["Synthetic observation"],photos:[],history:[{key:"item:item",decision:"accepted",comment:"Verified",reviewer:"Test clerk",at:now.toISOString()}]}],finalRecord:null},finalReview:true};
const finalBytes=await buildReportPdf(reviewed,reader);
assert((await PDFDocument.load(finalBytes)).getPageCount()>=1);
console.log("PDF smoke test passed: combined clerk and tenant review",finalBytes.length);

// The dedicated Key findings section follows the overview/contents, ends
// immediately before keys/meters/alarms, and links to the actual room pages.
const pageText=(page:ReturnType<PDFDocument["getPage"]>)=>{
 const contents=page.node.Contents();
 const streams=contents instanceof PDFArray?contents.asArray().map(ref=>page.doc.context.lookup(ref)):[contents];
 return streams.flatMap(obj=>{
  if(!(obj instanceof PDFRawStream))return [];
  const operators=Buffer.from(decodePDFRawStream(obj).decode()).toString("latin1");
  return Array.from(operators.matchAll(/<([0-9a-f]+)> Tj/gi),m=>Buffer.from(m[1],"hex").toString("latin1"));
 }).join(" ");
};
function verifyGlossaryOrder(pdf:PDFDocument,multipleContentsPages=false){
 const pages=pdf.getPages(),texts=pages.map(pageText);
 assert(texts[1].startsWith("Report contents "),"Contents must start immediately after the cover");
 const glossary=texts.findIndex(t=>t.startsWith("Glossary of terms "));
 const photoTerms=texts.findIndex((t,i)=>i>=glossary&&t.includes("Photo and record terms"));
 const overview=texts.findIndex(t=>t.startsWith("Inspection overview Recorded")||t.startsWith("Inspection overview A record"));
 assert(glossary>1&&photoTerms>=glossary&&overview>photoTerms,"Contents, glossary, photo terms and overview must appear in order");
 if(glossary===photoTerms)assert(texts[glossary].indexOf("Glossary of terms")<texts[glossary].indexOf("Photo and record terms"));
 const contents=texts.slice(1,glossary);
 assert(contents.every(t=>t.startsWith("Report contents ")||t.startsWith("Report contents (continued) ")),"Contents pages must precede the glossary");
 assert.equal(contents.length>1,multipleContentsPages,"Contents should expand to multiple pages as needed");
 const contentsText=contents.join(" ");
 for(const [title,index] of [["Glossary of terms",glossary],["Photo and record terms",photoTerms],["Inspection overview",overview]] as const){
  assert(contentsText.includes(title+" "+(index+1)+" "),"Incorrect contents page number for "+title);
  const contentsPage=pages.slice(1,glossary).find(p=>pageText(p).includes(title+" "+(index+1)+" "));
  assert(contentsPage,"Missing contents entry for "+title);
  const links=contentsPage.node.Annots()?.asArray().map(ref=>pdf.context.lookup(ref,PDFDict))??[];
  assert(links.some(a=>String(a.lookupMaybe(PDFName.of("Dest"),PDFArray)?.get(0))===String(pages[index].ref)),"Incorrect contents destination for "+title);
 }
}
// New glossary, room overview, declarations and practical guidance are rendered from actual report fields.
const guideData={...sample,report:{...sample.report,tenancyStartDate:"2026-11-18",tenantPresent:false},meters:[{meterType:"water",reading:null,serialNumber:null,location:"Outside",notes:"Access cover could not be opened."}],photos:[],signatures:[
 {...sample.signatures[0],storageKey:"fixture/available.png"},
 {signerRole:"tenant",signerName:"Fictional tenant",signerEmail:null,statement:"Reviewed the record.",signedAt:now,storageKey:"fixture/available.png"},
]};
const guide=await PDFDocument.load(await buildReportPdf(guideData,reader));
const guidePages=guide.getPages().map(pageText);
const guideText=guidePages.join(" ");
for(const phrase of ["Glossary of terms","Schedule of condition & cleanliness","Tenancy start date","18/11/2026",
 "Inspector signature","Tenant signature","Tenant present during inspection: No","Disclaimer & inspection scope",
 "Guidance for tenants","Care during the tenancy","GARDENS AND EXTERIOR AREAS","Access cover could not be opened."])assert(guideText.includes(phrase),"Missing "+phrase);
assert(guidePages.some(t=>t.includes("Inspector signature")&&t.includes("Tenant signature")),"Both recorded signatures should share a declaration page");
assert(guideText.includes("Signing this report does not confirm that an unrecorded test took place."));
assert(guideText.includes("cannot be required to pay for professional cleaning"));
const inventoryGuide=await PDFDocument.load(await buildReportPdf({...sample,report:{...sample.report,type:"inventory_only"},photos:[],signatures:[]},reader));
assert(!inventoryGuide.getPages().map(pageText).join(" ").includes("Guidance for tenants"),"Inventory Only is not tenancy handover");

for(const type of ["check_in","inventory_only"]){
 for(const manyRooms of [false,true]){
  const data={...sample,report:{...sample.report,type,summaryNotes:manyRooms?"More detail for the inspection. ".repeat(400)+"Final additional finding.":"Report-wide finding entered by the clerk."},photos:[],signatures:[],
   rooms:[{...sample.rooms[0],condition:"damaged",notes:"Scored edge beside the sink."},
     ...Array.from({length:manyRooms?33:0},(_,i)=>({...sample.rooms[0],id:"room-"+i,name:"Fictional room "+i,items:[]}))]};
  const pdf=await PDFDocument.load(await buildReportPdf(data,reader));
  const pages=pdf.getPages(),texts=pages.map(pageText);
  verifyGlossaryOrder(pdf,manyRooms);
  const start=texts.findIndex(t=>t.startsWith("Key findings "));
  const keys=texts.findIndex(t=>t.startsWith(type==="inventory_only"?"Keys, readings & alarm observations ":"Keys, meters & alarms "));
  assert(start>1&&keys>start,"Expected a dedicated Key findings section before keys: "+type);
  assert.equal(keys===start+1,!manyRooms,"Long additions must continue without displacing keys into the findings");
  assert(texts.slice(start+1,keys).every(t=>t.startsWith("Key findings (continued) ")));
  const findings=texts.slice(start,keys).join(" ");
  assert(findings.includes("Scored edge beside the sink."));
  assert(findings.includes(manyRooms?"Final additional finding.":"Report-wide finding entered by the clerk."));
  assert(!texts.slice(0,start).join(" ").includes("Scored edge beside the sink."));
  const room=pages.find((_,i)=>i>=keys&&texts[i].includes("01 / Kitchen"));
  assert(room,"Expected the full room entry");
  const links=pages[start].node.Annots()?.asArray().map(ref=>pdf.context.lookup(ref,PDFDict))??[];
  assert(links.some(annot=>String(annot.lookupMaybe(PDFName.of("Dest"),PDFArray)?.get(0))===String(room.ref)),"Finding must link to the correct room page");
 }
 const clean=await PDFDocument.load(await buildReportPdf({...sample,report:{...sample.report,type},photos:[],signatures:[]},reader));
 const empty=clean.getPages().find(page=>pageText(page).startsWith("Key findings "));
 assert(empty&&pageText(empty).includes("No key findings were recorded."));
 assert.equal(empty.node.Annots()?.size()??0,0,"Clean inventory should not claim findings.");
 console.log("Key findings link and pagination smoke passed:",type);
}

// Every room and evidence continuation includes the compact key, with internal
// destinations pointing to the two full glossary headings, not external URLs.
for(const type of ["check_in","inventory_only"] as const){
 const rooms=[
   {...sample.rooms[0],name:"Kitchen",items:Array.from({length:16},(_,i)=>({
     ...sample.rooms[0].items[0],id:"room-item-"+i,name:"Wall section "+(i+1),condition:"fair",cleanliness:"clean",notes:"Recorded comment. ".repeat(35),
   }))},
   {...sample.rooms[0],id:"bedroom",name:"Bedroom",items:[]},
 ];
 const data:PdfReportData={...sample,report:{...sample.report,type},photos:[],signatures:[],rooms};
 const pdf=await PDFDocument.load(await buildReportPdf(data,reader));
 const pages=pdf.getPages(),texts=pages.map(pageText);
 const glossary=texts.findIndex(t=>t.startsWith("Glossary of terms "));
 const roomPages=texts.flatMap((t,i)=>t.includes("Rating glossary")?[i]:[]);
 assert(roomPages.length>=3,"Expected visible legend on several room pages, including continuation");
 const continuations=texts.flatMap((t,i)=>i>glossary&&t.startsWith("01 / Kitchen (continued)")?[i]:[]);
 assert(continuations.length>=1&&continuations.every(i=>roomPages.includes(i)),"Room continuations lost the rating key");
 assert(roomPages.some(i=>texts[i].includes("02 / Bedroom")),"Second room lost the rating key");
 for(const i of roomPages){
   assert(texts[i].includes("Condition key Excellent Good Fair Poor Damaged N/A"),"Missing complete condition legend");
   assert(texts[i].includes("Cleanliness key Clean Generally clean Fair Poor Very poor N/A"),"Missing complete cleanliness legend");
   const anchors=pages[i].node.Annots()?.asArray().map(ref=>pdf.context.lookup(ref,PDFDict).lookupMaybe(PDFName.of("Dest"),PDFArray))
      .filter(dest=>dest&&String(dest.get(0))===String(pages[glossary].ref)&&String(dest.get(1))==="/FitH")??[];
   assert(anchors.length>=2&&new Set(anchors.map(a=>String(a!.get(2)))).size===2,"Rating and photo reference links should target both distinct headings");
 }
 const text=texts.slice(glossary).join(" ");
 const sections=["Disclaimer & inspection scope","Safety & supporting records","Reviewing the report",
    ...(type==="check_in"?["Guidance for tenants","Care during the tenancy"]:[]),
    type==="check_in"?"Sign-off & declarations":"Clerk\x92s sign-off"];
 const indexes=sections.map(title=>text.indexOf(title));
 assert(indexes.every((index,i)=>index>=0&&(i===0||index>indexes[i-1])),"Legal guidance must precede the declaration");
 assert(texts.at(-1)?.startsWith(type==="check_in"?"Sign-off & declarations":"Clerk\x92s sign-off"),"Signature declaration must be the final report section");
 console.log("Compact glossary, continuation anchors and closing declaration passed:",type);
}
// Template Studio custom cover presets must preserve the same report section order.
for(const type of ["check_in","inventory_only"] as const){
 for(const preset of ["signature","editorial","split","ledger","panorama"] as const){
  const data:PdfReportData={...sample,report:{...sample.report,type},photos:[],signatures:[],reportTemplate:{preset,font:"sans",accent:"#12065C",title:"",photoFit:"contain",showCoverPhoto:true}};
  verifyGlossaryOrder(await PDFDocument.load(await buildReportPdf(data,reader)));
 }
 console.log("Glossary and linked contents order passed in all templates:",type);
}
// Postal cover address is rendered in component order, with an atomic postcode.
const coverRows=(page:ReturnType<PDFDocument["getPage"]>)=>{
 const contents=page.node.Contents();
 const streams=contents instanceof PDFArray?contents.asArray().map(ref=>page.doc.context.lookup(ref)):[contents];
 return streams.flatMap(obj=>obj instanceof PDFRawStream?Array.from(Buffer.from(decodePDFRawStream(obj).decode()).toString("latin1").matchAll(/<([0-9a-f]+)> Tj/gi),m=>Buffer.from(m[1],"hex").toString("latin1")):[]);
};
for (const type of ["check_in","check_out","mid_term","inventory_only"] as const) {
 for (const property of [
  {...sample.property,addressLine1:"132 Fictional Avenue",city:"Sampleton",postcode:"AB1 2CD"},
  {...sample.property,addressLine1:"132 Fictional Avenue, Sampleton, ab12cd",city:"Sampleton",postcode:"AB1 2CD"},
  {...sample.property,addressLine1:"132 Fictional Avenue, Sampleton, AB1 2CD",city:null,postcode:""},
  {...sample.property,addressLine1:"Flat 12, 132 Fictional Avenue",addressLine2:"Building A, Second Floor",city:"Sampleton",postcode:"AB1 2CD"}
 ]) {
  const data={...sample,report:{...sample.report,type},property,photos:[],signatures:[]};
  const rendered=await PDFDocument.load(await buildReportPdf(data,reader));
  const rows=coverRows(rendered.getPage(0));
  assert.equal(rows.filter(x=>x==="AB1 2CD").length,1,type+": postcode must be a single, unique row");
  const town=rows.indexOf("Sampleton"), postcode=rows.indexOf("AB1 2CD");
  assert(town>=0&&postcode===town+1,type+": town must immediately precede postcode");
  assert(rows.slice(0,town).join(" ").includes("132 Fictional Avenue"),type+": street must precede town");
 }
 console.log("Postal address cover passed:",type);
}
for(const preset of ["signature","editorial","split","ledger","panorama"] as const){
 const data:PdfReportData={...sample,property:{...sample.property,addressLine1:"132 Fictional Avenue",city:"Sampleton",postcode:"AB1 2CD"},photos:[],signatures:[],reportTemplate:{preset,font:"sans",accent:"#12065C",title:"",photoFit:"contain",showCoverPhoto:true}};
 const rows=coverRows((await PDFDocument.load(await buildReportPdf(data,reader))).getPage(0));
 assert.equal(rows.indexOf("AB1 2CD"),rows.indexOf("Sampleton")+1);
 assert(rows.indexOf("Sampleton")>=0);
 console.log("Postal address template passed:",preset);
}

// The commissioning agent belongs on the cover; the actual inspector is separate.
const recipientName="Example Lettings Agency";
for(const type of ["check_in","check_out","mid_term","inventory_only"] as const){
 for(const recordedName of [recipientName,"   ",null]){
  const data:PdfReportData={...sample,report:{...sample.report,type,clerkName:"Independent Test Inspector"},property:{...sample.property,landlordName:recordedName},photos:[],signatures:[]};
  const pdf=await PDFDocument.load(await buildReportPdf(data,reader));
  const covers=coverRows(pdf.getPage(0));
  const at=covers.indexOf("PREPARED FOR");
  assert(at>=0&&covers.slice(at+1,at+4).join(" ").includes(recordedName?.trim()||"Not recorded"),"Wrong cover recipient: "+type);
  assert(!covers.includes("PREPARED BY")&&!covers.join(" ").includes("Independent Test Inspector"),"Inspector incorrectly presented as the recipient");
  const body=pdf.getPages().slice(1).flatMap(coverRows).join(" ");
  assert(body.includes("Inspector")&&body.includes("Independent Test Inspector"),"Inspector identity missing: "+type);
 }
 console.log("Prepared-for report cover passed:",type);
}
for(const preset of ["signature","editorial","split","ledger","panorama"] as const){
 const data:PdfReportData={...sample,property:{...sample.property,landlordName:recipientName},photos:[],signatures:[],reportTemplate:{preset,font:"sans",accent:"#12065C",title:"",photoFit:"contain",showCoverPhoto:true}};
 const rows=coverRows((await PDFDocument.load(await buildReportPdf(data,reader))).getPage(0));
 const at=rows.indexOf("PREPARED FOR");
 assert(at>=0&&rows.slice(at+1,at+4).join(" ").includes(recipientName),"Template missing correct recipient: "+preset);
 assert(!rows.includes("PREPARED BY"));
 console.log("Prepared-for template passed:",preset);
}
// Signed PDFs end with actual signature artwork, not with legal notes or
// status-only overflow. Verify every report type and configurable cover preset.
function assertLastSignaturePage(pdf:PDFDocument,type:string,expectedImages:number){
 const pages=pdf.getPages(),texts=pages.map(pageText),last=pages.at(-1)!;
 const title=type==="check_in"?"Sign-off & declarations":type==="inventory_only"?"Clerk\x92s sign-off":"DECLARATION & SIGNATURES";
 assert(texts.at(-1)?.startsWith(title),"The last report page must contain the declaration: "+type);
 const contents=last.node.Contents();
 const streams=contents instanceof PDFArray?contents.asArray().map(ref=>last.doc.context.lookup(ref)):[contents];
 const operators=streams.flatMap(obj=>obj instanceof PDFRawStream?[Buffer.from(decodePDFRawStream(obj).decode()).toString("latin1")]:[]).join(" ");
 const count=Array.from(operators.matchAll(/\/[\w-]+ Do\b/g)).length;
 assert.equal(count,expectedImages,"The final page must visibly draw the expected signature images: "+type);
 const actualBody=texts.filter(t=>!t.startsWith("Report contents")).join(" ");
 const disclaimer=type==="check_in"||type==="inventory_only"?"Disclaimer & inspection scope":"DISCLAIMER & INSPECTION SCOPE";
 const legalAt=actualBody.indexOf(disclaimer),signAt=actualBody.indexOf(title);
 assert(legalAt>=0&&signAt>legalAt,"Legal guidance must be before sign-off: "+type);
 if(type!=="mid_term"){
  const contentsText=texts.filter(t=>t.startsWith("Report contents")).join(" ");
  const entry=type==="check_out"?"Declaration & signatures":title;
  const headingPage=texts.findIndex(t=>t.startsWith(title))+1;
  assert(contentsText.includes(entry+" "+headingPage+" "),"Contents must reference the final declaration section: "+type);
 }
}
for(const type of ["check_in","check_out","mid_term","inventory_only"] as const){
 const signatures=type==="inventory_only"?[reviewed.signatures[0]]:reviewed.signatures;
 for(const preset of [null,"signature","editorial","split","ledger","panorama"] as const){
  const data:PdfReportData={...sample,report:{...sample.report,type,status:"signed",lockedAt:now},photos:[],signatures,
    strictSignatures:true,...(preset?{reportTemplate:{preset,font:"sans",accent:"#12065C",title:"",photoFit:"contain",showCoverPhoto:true}}:{})};
  const pdf=await PDFDocument.load(await buildReportPdf(data,reader));
  // The fixture has no logo or evidence: Do operations are signature drawings only.
  assertLastSignaturePage(pdf,type,signatures.length);
 }
 console.log("Final signature artwork, legal order and template pagination passed:",type);
}
// Long tenant observations and lengthy declarations still leave the last
// page for the actual signature (not an extra legal/status page).
for(const type of ["check_in","check_out"] as const){
 const tenantReview={...reviewed.tenantReview!,groups:reviewed.tenantReview!.groups.map(g=>({
  ...g,comments:Array.from({length:42},(_,i)=>"Long fictional feedback "+i+" "+("Detailed observation about the inspected item. ".repeat(14))),
 }))};
 const signatures=reviewed.signatures.map((sig,i)=>i===1?{...sig,statement:"Long fictional statement. ".repeat(500)}:sig);
 const data:PdfReportData={...reviewed,report:{...reviewed.report,type},photos:[],logoBytes:undefined,signatures,tenantReview};
 const pdf=await PDFDocument.load(await buildReportPdf(data,reader));
 assertLastSignaturePage(pdf,type,1);
 assert(pdf.getPages().map(pageText).join(" ").includes("Long fictional feedback 41"),"Long tenant feedback was truncated");
 console.log("Long tenant feedback and signature continuation passed:",type);
}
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
for(const front of [null,"fixture/available.png"]){const data={...unsignedMid,report:{...unsignedMid.report,clerkName:"Example Inspection Company / Example Clerk"},property:{...unsignedMid.property,addressLine1:"Example property",addressLine2:"Second floor, apartment 123",city:"London",postcode:"W1 0AA",frontPhotoKey:front},logoBytes:image,customLogo:true};const bytes=await buildReportPdf(data,reader);assert((await PDFDocument.load(bytes)).getPageCount()>=2);console.log("Mid-term inspection cover rendered",front?"with photo":"without photo",bytes.length);}

// User-provided Unicode, including names and unsupported emoji, must not break export.
for(const type of ["check_in","check_out","mid_term","inventory_only"]){const data={...unsignedMid,report:{...unsignedMid.report,type,clerkName:"Ștefan 李",summaryNotes:"Inspection complete ✅"},property:{...unsignedMid.property,addressLine1:"1 Șoseaua 李"},rooms:[{...sample.rooms[0],name:"Kitchen 🔧",notes:"Wall mark ✅"}]};assert((await PDFDocument.load(await buildReportPdf(data,reader))).getPageCount()>=2);console.log("Unicode PDF smoke passed",type);}

const standalone={...sample,report:{...sample.report,type:"inventory_only",status:"signed",lockedAt:now},signatures:[{...sample.signatures[0],storageKey:"fixture/available.png"}],strictSignatures:true};const standalonePdf=await PDFDocument.load(await buildReportPdf(standalone,reader));assert(standalonePdf.getPageCount()>=2);assert(standalonePdf.getTitle()?.startsWith("Inventory Only"));console.log("Standalone inventory final PDF passed with clerk signature only");

import {buildGalleryManifest,galleryImageLink} from "../src/api/lib/gallery-manifest";
const galleryUrl="https://www.in360view.co.uk/api/report-gallery/"+"a".repeat(64);
for(const type of ["check_in","check_out","inventory_only","mid_term"]){
 const photos=Array.from({length:101},(_,i)=>({...sample.photos[0],id:"photo-"+i,storageKey:"fixture/available.png",caption:"Synthetic evidence "+i}));
 const data={...sample,report:{...sample.report,type},property:{...sample.property,frontPhotoKey:"fixture/available.png"},photos,galleryUrl,logoBytes:image};
 const manifest=buildGalleryManifest(data);
 assert.equal(manifest.folders.find(r=>r.name==="Kitchen")?.images.length,101);
 assert.equal(galleryImageLink(galleryUrl,"photo-100"),galleryUrl+"?photo=photo-100");
 // Render 3 images for each report type; manifest tests cover pagination-sized room.
 const result=await PDFDocument.load(await buildReportPdf({...data,photos:photos.slice(0,3)},reader));
 const urls:string[]=[];
 for(const page of result.getPages())for(const ref of page.node.Annots()?.asArray()??[]){
  const annot=result.context.lookup(ref,PDFDict);
  const action=annot.lookupMaybe(PDFName.of("A"),PDFDict);
  const uri=action?.lookupMaybe(PDFName.of("URI"),PDFString);
  if(uri)urls.push(uri.decodeText());
 }
 assert(urls.includes(galleryUrl),"Missing cover/gallery link "+type);
 for(const p of photos.slice(0,3))assert(urls.includes(galleryUrl+"?photo="+p.id),"Missing image link "+type);
 const photoAnchors=(result.getPage(0).node.Annots()?.asArray()??[])
   .map(ref=>result.context.lookup(ref,PDFDict))
   .filter(annot=>annot.lookupMaybe(PDFName.of("A"),PDFDict)?.lookupMaybe(PDFName.of("URI"),PDFString)?.decodeText()===galleryUrl+"?photo=cover");
 assert.equal(photoAnchors.length,1,"Exactly one link must cover the property photograph: "+type);
 const rect=photoAnchors[0].lookup(PDFName.of("Rect"),PDFArray);
 const [left,bottom,right,top]=[0,1,2,3].map(i=>rect.lookup(i,PDFNumber).asNumber());
 const width=right-left,height=top-bottom;
 if(type==="mid_term") {
  assert(width<result.getPage(0).getWidth()*.53&&bottom>=290,"Mid-Term must use a left column");
 } else {
  assert(width>result.getPage(0).getWidth()*.8&&width>height&&top<=540,"Inventory must place a wide photo below the address");
 }
 console.log("Gallery URI smoke passed",type,urls.length);
}

// Stress the actual PDF embeds, rather than just its gallery manifest. No live customer media.
const {default:sharp}=await import("sharp");
let seed=42;
const noise=Buffer.alloc(1600*1000*3);
for(let i=0;i<noise.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;noise[i]=seed>>>24;}
const ordinary=await sharp(noise,{raw:{width:1600,height:1000,channels:3}}).jpeg({quality:82}).toBuffer();
const portrait=await sharp(ordinary).withMetadata({orientation:6}).jpeg().toBuffer();
const thumb=await sharp(ordinary).resize(400).jpeg().toBuffer();
// A 590-photo inventory used to allocate less than 10 KB to its full-page cover.
// Assert the actual embedded cover keeps a useful resolution, not just a larger budget.
const coverImageInfo=(pdf:PDFDocument)=>{
 const xobjects=pdf.getPage(0).node.Resources()?.lookupMaybe(PDFName.of("XObject"),PDFDict);
 const images=(xobjects?.values()??[]).map(ref=>pdf.context.lookup(ref,PDFRawStream))
   .filter(obj=>String(obj.dict.get(PDFName.of("Subtype")))==="/Image")
   .map(obj=>({width:obj.dict.lookup(PDFName.of("Width"),PDFNumber).asNumber(),
               height:obj.dict.lookup(PDFName.of("Height"),PDFNumber).asNumber(),bytes:obj.getContents().length}));
 return images.sort((a,b)=>b.width*b.height-a.width*a.height)[0];
};
const coverEvidence=Array.from({length:590},(_,i)=>({...sample.photos[0],id:"small-evidence-"+i,storageKey:"fixture/small-evidence.png"}));
for(const type of ["check_in","check_out","mid_term","inventory_only"] as const){
 const data:PdfReportData={...sample,report:{...sample.report,type},signatures:[],
  property:{...sample.property,frontPhotoKey:"fixture/high-resolution-cover.jpg",frontPhotoThumbKey:"fixture/cover-thumb.jpg"},
  photos:type==="check_in"?coverEvidence:[]};
 const reads:string[]=[];
 const bytes=await buildReportPdf(data,async key=>{reads.push(key);return key==="fixture/high-resolution-cover.jpg"?portrait:key==="fixture/cover-thumb.jpg"?thumb:image;},true);
 const embedded=coverImageInfo(await PDFDocument.load(bytes));
 assert(embedded&&Math.max(embedded.width,embedded.height)>=1200,"Cover degraded to a thumbnail: "+type);
 assert(embedded.height>embedded.width,"Portrait cover orientation was not preserved: "+type);
 assert(embedded.bytes<=600_000,"Cover exceeds dedicated budget: "+type);
 assert(!reads.includes("fixture/cover-thumb.jpg"),"Available cover original was not preferred: "+type);
 console.log("High-resolution cover smoke passed",type,embedded.width,embedded.height,embedded.bytes,"bytes; evidence count",data.photos.length);
}
const stressPhotos=Array.from({length:120},(_,i)=>({...sample.photos[0],id:"stress-"+i,storageKey:"stress/"+i+".jpg",thumbKey:"stress/"+i+"_thumb.jpg"}));
const midStress={...unsignedMid,rooms:[{...sample.rooms[0],roomType:"mid_term_checklist"}],photos:stressPhotos};
let transient=0,active=0,peak=0;
const stressRead=async (key:string)=>{
  peak=Math.max(peak,++active);
  try {
    await new Promise(resolve=>setTimeout(resolve,2));
    if(key.endsWith("8.jpg")&&key==="stress/8.jpg")return Buffer.from("broken original");
    if(key==="stress/50.jpg"&&++transient===1)return null;
    if(key.endsWith("_thumb.jpg"))return key==="stress/8_thumb.jpg"?thumb:null;
    return key==="stress/44.jpg"?portrait:ordinary;
  } finally {active--;}
};
const start=performance.now();
const stressResult=await PDFDocument.load(await buildReportPdf(midStress,stressRead,true));
const xobjects=new Set<string>();
for(const page of stressResult.getPages()){
  const resources=page.node.Resources();
  const objects=resources?.lookupMaybe(PDFName.of("XObject"),PDFDict);
  for(const obj of objects?.values()??[])xobjects.add(String(obj));
}
assert.equal(xobjects.size,stressPhotos.length,"Every registered photo must actually be in the PDF");
assert.equal(transient,2);
assert(peak<=4&&peak>=2,"Storage reads must be concurrent but bounded");
await assert.rejects(()=>buildReportPdf({...midStress,photos:stressPhotos.slice(0,3)},async key=>key.startsWith("stress/1")?null:ordinary,true),
  error=>error instanceof IncompletePdfEvidence&&error.references.join(",")==="01-P02");
console.log("Large mid-term evidence smoke passed:",xobjects.size,"embedded photos, retry and thumbnail recovery, permanent-loss guard;",Math.round(performance.now()-start),"ms");

// Check-In findings only summarise recorded issues supported by the clerk rating.
const rated={...reviewed,rooms:[{...sample.rooms[0],items:[{...sample.rooms[0].items[0],condition:"damaged",notes:"Light damage recorded on the lower wall."}]}],photos:[],galleryUrl:null};
const [withFinding,withoutFinding]=await Promise.all([
 buildReportPdf(rated,reader),
 buildReportPdf({...rated,rooms:rated.rooms.map(room=>({...room,items:room.items.map(item=>({...item,condition:"good"}))}))},reader),
]).then(files=>Promise.all(files.map(file=>PDFDocument.load(file))));
const links=withFinding.getPages().flatMap(p=>p.node.Annots()?.asArray()??[]);
const baselineLinks=withoutFinding.getPages().flatMap(p=>p.node.Annots()?.asArray()??[]);
assert.equal(links.length,baselineLinks.length+1,"One clerk-rated finding should add one internal link");
assert(withFinding.getPages().some(page=>pageText(page).startsWith("Key findings ")&&pageText(page).includes("Light damage recorded on the lower wall.")));
assert(withoutFinding.getPages().some(page=>pageText(page).startsWith("Key findings ")&&pageText(page).includes("No key findings were recorded.")));
console.log("Check-In findings smoke passed");

// Tenant evidence is still the original attached image, with exactly one link per file.
const sampleReview=reviewed.tenantReview!;
const reviewWithPhoto={...reviewed,photos:[],galleryUrl,tenantReview:{...sampleReview,groups:sampleReview.groups.map(group=>({
 ...group,photos:[{assetId:"supplemental",storageKey:"fixture/tenant-available.png",caption:"Fictional tenant evidence"}],
}))}};
const checkedReview=await PDFDocument.load(await buildReportPdf(reviewWithPhoto,reader,true));
const tenantLinks=checkedReview.getPages().flatMap(page=>page.node.Annots()?.asArray()??[]).map(ref=>
 checkedReview.context.lookup(ref,PDFDict).lookupMaybe(PDFName.of("A"),PDFDict)?.lookupMaybe(PDFName.of("URI"),PDFString)?.decodeText());
assert.equal(tenantLinks.filter(uri=>uri===galleryImageLink(galleryUrl,"tenant-supplemental")).length,1);
await assert.rejects(()=>buildReportPdf(reviewWithPhoto,async key=>key.includes("tenant-")?null:reader(key),true),/tenant photograph is unavailable/);
console.log("Tenant review evidence, link and strict finalisation smoke passed");

