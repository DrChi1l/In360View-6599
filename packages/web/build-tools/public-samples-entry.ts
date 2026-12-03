import { mkdir,readFile,writeFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { UK_RATES, AREA_LABELS } from "../src/api/lib/pricing";
import assert from "node:assert/strict";
import sharp from "sharp";
import { buildReportPdf,type PdfReportData } from "../src/api/lib/pdf";
import { checklistRoomType } from "../src/api/lib/mid-term";

// Only fictional data. No database calls, no real photo links, no real signatures.
process.env.WEBSITE_URL="";
const out=new URL("../public/samples/",import.meta.url);
await mkdir(out,{recursive:true});
const logo=await readFile(new URL("../public/images/logo-wordmark.png",import.meta.url));
const at=new Date("2026-11-17T10:00:00Z");
const facade=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="680" viewBox="0 0 960 680"><rect width="960" height="680" fill="#dde5ee"/><path d="M0 560H960V680H0Z" fill="#8fa48f"/><path d="M198 260L480 70 762 260" fill="#586274"/><rect x="230" y="254" width="500" height="326" fill="#b59c85"/><rect x="262" y="300" width="120" height="102" fill="#f7f2e8"/><rect x="278" y="313" width="88" height="76" fill="#9eb2c4"/><rect x="575" y="300" width="120" height="102" fill="#f7f2e8"/><rect x="591" y="313" width="88" height="76" fill="#9eb2c4"/><path d="M322 313V389M278 351H366M635 313V389M591 351H679" stroke="#f7f2e8" stroke-width="5"/><rect x="431" y="404" width="98" height="176" rx="2" fill="#31394c"/><circle cx="512" cy="494" r="4" fill="#e0c09c"/><rect x="28" y="620" width="904" height="42" rx="6" fill="#ffffff"/><text x="480" y="647" font-family="sans-serif" font-size="17" text-anchor="middle" fill="#23273a">ILLUSTRATION — FICTIONAL PROPERTY</text></svg>`)).png().toBuffer();
const interior=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="620"><rect width="960" height="620" fill="#eae6df"/><path d="M0 450H960V620H0Z" fill="#b9a18a"/><rect x="80" y="80" width="260" height="190" fill="#d1dfe8" stroke="#fdfdfb" stroke-width="18"/><path d="M210 80V270M80 175H340" stroke="#fdfdfb" stroke-width="10"/><rect x="400" y="280" width="470" height="172" fill="#82918a"/><rect x="390" y="264" width="490" height="23" fill="#c3b9aa"/><path d="M530 290V450M670 290V450M770 290V450" stroke="#d6ded6" stroke-width="3"/><ellipse cx="505" cy="276" rx="70" ry="9" fill="#8a9095"/><path d="M520 274V231Q520 209 543 209Q562 209 562 232" stroke="#a1a9ae" stroke-width="9" fill="none"/><path d="M155 375l21-4" stroke="#92918b" stroke-width="5" stroke-linecap="round"/><rect x="28" y="557" width="904" height="42" rx="5" fill="white"/><text x="480" y="584" text-anchor="middle" font-size="17" font-family="sans-serif" fill="#23273a">ILLUSTRATIVE EVIDENCE — NOT A CUSTOMER PHOTO</text></svg>`)).png().toBuffer();
const reader=async (key:string)=>key==="fixture/front.png"?facade:key==="fixture/kitchen.png"?interior:null;
const item=(id:string,name:string,description:string,notes:string|null,condition="good",changeStatus:string|null=null,previousItemId:string|null=null)=>({id,name,quantity:1,condition,cleanliness:"clean",description,notes,changeStatus,previousItemId});
for(const [type,file] of [["check_in","check-in"],["check_out","check-out"],["mid_term","mid-term"]] as const){
 const mid=type==="mid_term",co=type==="check_out";
 const rooms:PdfReportData["rooms"]=mid?[{id:"kitchen",name:"Kitchen",roomType:checklistRoomType,condition:null,cleanliness:null,notes:"Illustrative inspection observations only.",items:[item("walls","Walls & Ceilings","Satisfactory",null),item("sink","Sink/Taps","Good",null),item("damp","Signs of Damp, Mold, or Leaks","Satisfactory",null)]}]:[{id:"kitchen",name:"Kitchen",condition:"good",cleanliness:"clean",notes:"Illustrative room assessment.",items:[item("walls","Walls","Painted walls",co?"Additional light surface mark noted at check-out.":"Minor surface mark near window.",co?"fair":"good",co?"changed":null,co?"previous-wall":null),item("sink","Sink and taps","Single bowl sink with mixer tap","Clean at inspection"),item("floor","Flooring","Wood-effect flooring","No additional defects recorded in this example")]}];
 const data:PdfReportData={
 report:{id:"DEMO-"+file,type,status:"completed",reference:"DEMO-"+file.toUpperCase(),inspectionDate:at,clerkName:"Demonstration clerk",clerkEmail:null,tenantPresent:false,weather:null,generalCondition:"good",generalCleanliness:"clean",maintenanceIssues:co?"Illustrative surface mark; responsibility not determined.":null,tenantObservations:null,summaryNotes:"SAMPLE ONLY — fictional property and illustrative evidence. Not a real inspection or signed report.",completedAt:at,lockedAt:null},
 property:{addressLine1:"DEMONSTRATION PROPERTY",addressLine2:"Fictional address — not a real property",city:null,postcode:"",reference:"DEMO",propertyType:"Flat",furnishing:"Unfurnished",bedrooms:2,bathrooms:1,frontPhotoKey:"fixture/front.png",landlordName:null,landlordEmail:null,tenantName:null,tenantEmail:null,notes:"Fictional data only."},
 rooms,photos:[{id:"demo-photo",roomId:"kitchen",itemId:"walls",caption:"Fictional kitchen illustration; not photographic evidence of a real property",storageKey:"fixture/kitchen.png",thumbKey:null,createdAt:at}],signatures:[],
 meters:mid?[]:[{id:"meter",meterType:"electricity",serialNumber:"DEMO",reading:"01234",location:"Hallway — illustrative only"}],keys:mid?[]:[{description:"Front door keys",quantity:2,notes:"Illustrative key record"}],alarms:[],previousItems:co?{"previous-wall":{condition:"good",cleanliness:"clean",description:"Painted walls; minor mark near window"}}:{},logoBytes:logo
 };
 const raw=await buildReportPdf(data,reader);
 const doc=await PDFDocument.load(raw);
 const font=await doc.embedFont("Helvetica-Bold");
 for(const page of doc.getPages())page.drawText("SAMPLE ONLY / FICTIONAL DATA",{x:44,y:page.getHeight()-20,size:8,font});
 const bytes=await doc.save();assert(doc.getPageCount()>=2);await writeFile(new URL(file+".pdf",out),bytes);
 console.log("Public synthetic sample generated:",file,doc.getPageCount(),"pages",bytes.length);
}

// Regenerate the downloadable tariff from the same source used by booking and invoicing.
const tariff=await PDFDocument.create();const page=tariff.addPage([595.28,841.89]);const regular=await tariff.embedFont(StandardFonts.Helvetica),bold=await tariff.embedFont(StandardFonts.HelveticaBold);const ink=rgb(.07,.024,.361),grey=rgb(.28,.30,.34);const brandImage=await tariff.embedPng(logo);const brandSize=brandImage.scaleToFit(155,50);page.drawImage(brandImage,{x:44,y:800-brandSize.height,...brandSize});const write=(s:string,x:number,y:number,size=11,b=false,colour=grey)=>page.drawText(s,{x,y,size,font:b?bold:regular,color:colour});write("UK PRICE LIST",44,725,29,true,ink);write("Inventories • Inspections • Reports",44,701,11);let y=663;for(const area of Object.keys(UK_RATES) as (keyof typeof UK_RATES)[]){page.drawRectangle({x:44,y:y-9,width:507,height:30,color:ink});write(AREA_LABELS[area],56,y,14,true,rgb(1,1,1));y-=33;write("Service",56,y,10,true);write("Up to 4 bedrooms",310,y,10,true);write("5 bedrooms",460,y,10,true);for(const [key,label] of [["check_in","Check-In Inventory"],["inventory_only","Inventory Only"],["check_out","Check-Out Inventory"]] as const){y-=27;page.drawLine({start:{x:44,y:y-8},end:{x:551,y:y-8},thickness:.5,color:rgb(.85,.85,.88)});write(label,56,y,11,key==="inventory_only",ink);write("£"+UK_RATES[area][key][0],350,y,11,true,ink);write("£"+UK_RATES[area][key][1],480,y,11,true,ink);}y-=50;}write("Mid-Term Inspection: £50",44,y,14,true,ink);write("Mid-term packages from £25 depending on location and booking.",44,y-24,10);write("Six or more bedrooms and special requirements: quote on request.",44,y-42,10);write("www.in360view.co.uk",44,35,10,true,ink);await writeFile(new URL("../public/in360view-price-list.pdf",import.meta.url),await tariff.save());console.log("UK tariff PDF regenerated from agreed rates");

// Cache the openly licensed festive image at build time, if the source is reachable.
try{
 const response=await fetch("https://upload.wikimedia.org/wikipedia/commons/5/51/Charing%2C_Kent_High_Street_at_night%2C_with_Christmas_lights.jpg",{headers:{"User-Agent":"In360View website image build (https://www.in360view.co.uk/)"},signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error("HTTP "+response.status);
 const bytes=Buffer.from(await response.arrayBuffer());
 if(bytes.length>10_000_000)throw new Error("Image too large");
 const optimized=await sharp(bytes).rotate().resize({width:1920,withoutEnlargement:true}).webp({quality:85}).toBuffer();
 await writeFile(new URL("../public/images/christmas-street.webp",import.meta.url),optimized);
 console.log("Licensed festive street photograph cached",optimized.length);
}catch(error){console.warn("Christmas photo cache unavailable; browser uses the credited source directly.",String(error));}
