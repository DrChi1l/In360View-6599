import { expect,test } from "bun:test";
import { PDFDocument } from "pdf-lib";
import { PNG } from "pngjs";
import { buildReportPdf, IncompletePdfEvidence, type PdfReportData } from "../src/api/lib/pdf";

const at=new Date("2026-12-12T10:00:00Z");
const picture=PNG.sync.write({width:2,height:2,data:Buffer.from([
  115,45,33,255,24,48,66,255,50,80,100,255,60,70,90,255
])} as PNG);
const base:PdfReportData={
  report:{id:"dummy-report",type:"check_in",status:"completed",reference:"CI-DUMMY",inspectionDate:at,clerkName:"Test clerk",clerkEmail:null,tenantPresent:false,weather:null,generalCondition:"good",generalCleanliness:"clean",maintenanceIssues:null,tenantObservations:null,summaryNotes:null,completedAt:at,lockedAt:null},
  property:{addressLine1:"1 Fictional Street",addressLine2:null,city:null,postcode:"",reference:null,propertyType:"Flat",furnishing:"Unfurnished",bedrooms:1,bathrooms:1,landlordName:null,landlordEmail:null,tenantName:null,tenantEmail:null,notes:null},
  rooms:[{id:"kitchen",name:"Kitchen",condition:"good",cleanliness:"clean",notes:null,items:[{id:"walls",name:"Walls",quantity:1,condition:null,cleanliness:null,description:null,notes:null,changeStatus:null,previousItemId:null}]}],
  photos:[{id:"p1",roomId:"kitchen",itemId:"walls",caption:"Fictional evidence",storageKey:"p1.png",thumbKey:null,createdAt:at}],
  signatures:[{signerRole:"clerk",signerName:"Test clerk",signerEmail:null,statement:"Synthetic signature",signedAt:at,storageKey:"sig.png"}],
  meters:[],keys:[],alarms:[],previousItems:{},
};

for(const type of ["check_in","check_out","inventory_only","mid_term"] as const){
  test(type+" refuses an incomplete final PDF, then succeeds on retry",async()=>{
    const sample={...base,report:{...base.report,type,status:"signed",lockedAt:at},strictSignatures:true};
    const missing=async(key:string)=>key==="sig.png"?picture:null;
    await expect(buildReportPdf(sample,missing,true)).rejects.toBeInstanceOf(IncompletePdfEvidence);
    const ready=await buildReportPdf(sample,async()=>picture,true);
    expect((await PDFDocument.load(ready)).getPageCount()).toBeGreaterThan(2);
  });
}
test("an editable preview can still be opened with pending evidence",async()=>{
  expect((await PDFDocument.load(await buildReportPdf(base,async()=>null))).getPageCount()).toBeGreaterThan(2);
});
test("a complete 120-photo report still generates under the final safeguard",async()=>{
  const read=new Set<string>();
  const photos=Array.from({length:120},(_,i)=>({...base.photos[0]!,id:"p"+i,storageKey:"photos/"+i+".png"}));
  const data={...base,photos,report:{...base.report,status:"signed",lockedAt:at},strictSignatures:true};
  const bytes=await buildReportPdf(data,async key=>{if(key.startsWith("photos/"))read.add(key);return picture;},true);
  expect(read.size).toBe(120);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(20);
});

test("large reviewed check-in reads across one-photo items with four workers and keeps both signatures",async()=>{
  const items=Array.from({length:120},(_,i)=>({...base.rooms[0]!.items[0]!,id:"item-"+i,name:"Item "+i}));
  const photos=items.map((item,i)=>({...base.photos[0]!,itemId:item.id,id:"photo-"+i,storageKey:"photo-"+i+".png"}));
  const signatures=[...base.signatures,{...base.signatures[0]!,signerRole:"tenant" as const,signerName:"Test tenant",storageKey:"tenant-signature.png"}];
  const data:PdfReportData={...base,photos,signatures,rooms:[{...base.rooms[0]!,items}],strictSignatures:true,finalReview:true};
  let active=0,peak=0;
  const read=new Set<string>();
  const load=async(key:string)=>{
    active++;peak=Math.max(peak,active);
    await Bun.sleep(12);
    read.add(key);active--;
    return picture;
  };
  const rendered=await buildReportPdf(data,load,true);
  expect(peak).toBe(4);
  expect(photos.every(p=>read.has(p.storageKey))).toBe(true);
  expect(read.has("tenant-signature.png")).toBe(true);
  expect(read.has("sig.png")).toBe(true);
  expect((await PDFDocument.load(rendered)).getPageCount()).toBeGreaterThan(30);
  await expect(buildReportPdf(data,async key=>key==="tenant-signature.png"?null:picture,true)).rejects.toThrow("required signature image");
});

test("261 phone-resolution photos export with both signatures and required evidence",async()=>{
  const {default:sharp}=await import("sharp");
  const width=1600,height=1200;
  const pixels=Buffer.alloc(width*height*3);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*3;
    const texture=(x*x+y*y+x*y)%71;
    pixels[i]=(Math.floor(x/18)*7+texture)%256;
    pixels[i+1]=(Math.floor(y/17)*9+texture)%256;
    pixels[i+2]=(Math.floor((x+y)/19)*3+texture)%256;
  }
  const phone=await sharp(pixels,{raw:{width,height,channels:3}}).jpeg({quality:82}).toBuffer();
  const items=Array.from({length:261},(_,i)=>({...base.rooms[0]!.items[0]!,id:"room-item-"+i,name:"Inspection item "+i}));
  const photos=items.map((item,i)=>({...base.photos[0]!,itemId:item.id,id:"photo-"+i,storageKey:"phone/"+i+".jpg"}));
  const data:PdfReportData={...base,
    report:{...base.report,status:"signed",lockedAt:at},
    photos,rooms:[{...base.rooms[0]!,items}],
    signatures:[...base.signatures,{...base.signatures[0]!,signerRole:"tenant",signerName:"Test tenant",storageKey:"tenant.png"}],
    finalReview:true,strictSignatures:true,
  };
  const keys=new Set<string>();
  const t=performance.now();
  const pdf=await buildReportPdf(data,async key=>{
    keys.add(key);
    if(!key.startsWith("phone/"))return picture;
    await Bun.sleep(100);
    return phone;
  },true);
  const ms=Math.round(performance.now()-t);
  const doc=await PDFDocument.load(pdf);
  expect(photos.every(p=>keys.has(p.storageKey))).toBe(true);
  expect(keys.has("sig.png")&&keys.has("tenant.png")).toBe(true);
  expect(doc.getPageCount()).toBeGreaterThan(80);
  expect(pdf.byteLength).toBeLessThan(8_000_000);
  console.info("FICTIONAL_PHONE_PHOTO_BENCHMARK",{photos:photos.length,sourceBytesEach:phone.length,pages:doc.getPageCount(),ms});
},120_000);

test("review preview identifies missing evidence, thumbnail fallback and unavailable signature",async()=>{
 const data={...base,photos:[{...base.photos[0]!,thumbKey:"thumb.png"}]};
 let evidence:import("../src/api/lib/pdf").PdfEvidenceSummary|undefined;
 await buildReportPdf(data,async key=>key==="thumb.png"?picture:null,false,e=>{evidence=e;});
 expect(evidence?.thumbnailFallbacks).toBeGreaterThan(0);
 expect(evidence?.missingSignatures).toBe(1);
 await buildReportPdf(data,async()=>null,false,e=>{evidence=e;});
 expect(evidence?.missingPhotos).toBeGreaterThan(0);
 await buildReportPdf(data,async()=>picture,false,e=>{evidence=e;});
 expect(evidence).toEqual({missingPhotos:0,thumbnailFallbacks:0,missingSignatures:0});
});
