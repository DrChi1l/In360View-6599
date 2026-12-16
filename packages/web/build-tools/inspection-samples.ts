import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream } from "pdf-lib";
import sharp from "sharp";
import { buildReportPdf, type PdfReportData } from "../src/api/lib/pdf";

const approvedAssets = new URL("./samples/", import.meta.url);
const date = new Date("2026-12-15T10:00:00Z");

// Re-use only raster artwork from the repository's approved fictional samples.
// Do not transfer old page layouts, PDF metadata, links, signatures or text.
async function artwork(name: string) {
  const source = await PDFDocument.load(await readFile(new URL("approved-" + name + ".pdf", approvedAssets)));
  const seen = new Set<string>();
  const images: Buffer[] = [];
  for (const [, object] of source.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const dict = object.dict;
    if (dict.get(PDFName.of("Subtype"))?.toString() !== "/Image") continue;
    const w = dict.lookupMaybe(PDFName.of("Width"), PDFNumber)?.asNumber() ?? 0;
    const h = dict.lookupMaybe(PDFName.of("Height"), PDFNumber)?.asNumber() ?? 0;
    if (w < 200 || h < 200 || w / h > 3 || h / w > 3) continue;
    const filter = dict.get(PDFName.of("Filter"))?.toString();
    let image: Buffer;
    if (filter === "/DCTDecode") {
      image = Buffer.from(object.getContents());
    } else if (filter === "[ /ASCII85Decode /DCTDecode ]") {
      // The original PDFs wrap JPEG bytes in ASCII85. Decode that wrapper
      // only; leave JPEG data encoded for the shared photo renderer.
      const wrapper=object.dict.clone();
      wrapper.set(PDFName.of("Filter"),PDFName.of("ASCII85Decode"));
      image=Buffer.from(decodePDFRawStream(PDFRawStream.of(wrapper,object.getContents())).decode());
    } else continue;
    assert(image[0]===0xff && image[1]===0xd8,"Invalid approved JPEG artwork in " + name);
    const digest = createHash("sha256").update(image).digest("hex");
    if (seen.has(digest)) continue;
    seen.add(digest);
    images.push(image);
    if (images.length === 5) break;
  }
  assert(images.length >= 2, "Not enough approved fictional artwork for " + name);
  return images;
}

const formats = [
  {slug:"check-in", type:"check_in", prefix:"CI", title:"Check-In"},
  {slug:"check-out", type:"check_out", prefix:"CO", title:"Check-Out"},
  {slug:"mid-term", type:"mid_term", prefix:"MT", title:"Mid-Term"},
] as const;

export async function writePublicInspectionSamples(out: URL, logo: Uint8Array) {
  for (const {slug,type,prefix,title} of formats) {
    const images = await artwork(slug);
    if (type === "mid_term") {
      // The approved fictional artwork has a white fade baked into its lower
      // third. Trim that old graphic treatment for the new photo column only.
      const {width,height}=await sharp(images[0]).metadata();
      if(width&&height) images[0]=await sharp(images[0]).extract({left:0,top:0,width,height:Math.round(height*.59)}).jpeg({quality:92}).toBuffer();
    }
    const objectMap = new Map(images.map((image,index)=>["sample/" + index + ".jpg", image]));
    const rooms: PdfReportData["rooms"] = [
      {id:"hall", name:"Entrance hall", ...(type==="mid_term" ? {roomType:"mid_term_checklist"} : {}), condition:"good", cleanliness:"clean",
        notes:"Fictional example of an inspection observation.", items:[
        {id:"hall-floor",name:"Floor",quantity:1,condition:"good",cleanliness:"clean",description:"Wood-effect floor in this example.",notes:null,changeStatus:null,previousItemId:null}]},
      {id:"kitchen",name:"Kitchen", ...(type==="mid_term" ? {roomType:"mid_term_checklist"} : {}),condition:"fair",cleanliness:"generally_clean",
        notes:"Small chip to the worktop edge; monitor for deterioration.", items:[
        {id:"worktop",name:"Worktop",quantity:1,condition:"damaged",cleanliness:"clean",description:"Laminate worktop.",notes:"Small chip to the worktop edge.",changeStatus:type==="check_out"?"changed":null,previousItemId:type==="check_out"?"before-worktop":null}]},
    ];
    const photos: PdfReportData["photos"] = images.slice(1).map((_,i)=>({
      id:"illustration-" + i, roomId:i < 1 ? "hall" : "kitchen", itemId:null,
      caption:"Illustrative report photograph (fictional sample).",createdAt:date,
      storageKey:"sample/" + (i+1) + ".jpg",thumbKey:null,
    }));
    const data: PdfReportData = {
      report:{id:"example-" + slug,type,status:"draft",reference:prefix+"-SAMPLE-001",inspectionDate:date,
        clerkName:"Example Inventories",clerkEmail:null,tenantPresent:false,weather:null,
        generalCondition:"good",generalCleanliness:"generally_clean",maintenanceIssues:"Monitor the kitchen worktop chip.",
        tenantObservations:null,summaryNotes:"FICTIONAL SAMPLE. Illustrative evidence only. Not an issued inspection report.",completedAt:null,lockedAt:null},
      property:{addressLine1:"Flat 2, Example Court",addressLine2:"Fictional sample address",postcode:"",city:null,reference:null,propertyType:"Flat",furnishing:"Unfurnished",bedrooms:2,bathrooms:1,frontPhotoKey:"sample/0.jpg",landlordName:null,landlordEmail:null,tenantName:null,tenantEmail:null,notes:null},
      rooms, photos, signatures:[], meters:[],keys:[],
      previousItems:type==="check_out"?{"before-worktop":{condition:"good",cleanliness:"clean",description:"Laminate worktop without visible chips."}}:{},
      logoBytes:logo,brandLogoBytes:logo,galleryUrl:null,
      keyFindings:[{roomId:"kitchen",text:"Small chip to the kitchen worktop edge."}],
    };
    const bytes=await buildReportPdf(data,async(key)=>objectMap.get(key)??null);
    const report=await PDFDocument.load(bytes);
    assert(report.getPageCount()>=3, slug + " has missing pages");
    assert(report.getTitle()?.toLowerCase().includes(title.toLowerCase()), slug + " has the wrong template title");
    for (const page of report.getPages()) {
      for (const ref of page.node.Annots()?.asArray()??[]) {
        const action=report.context.lookup(ref,PDFDict).lookupMaybe(PDFName.of("A"), PDFDict);
        assert.notEqual(action?.get(PDFName.of("S"))?.toString(),"/URI",slug+" has an external link");
      }
    }
    await writeFile(new URL(slug+".pdf",out),bytes);
    console.log("Shared renderer public sample:",slug,report.getPageCount(),"pages",bytes.length,"bytes");
  }
}
