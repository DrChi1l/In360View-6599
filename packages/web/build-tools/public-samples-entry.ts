import { mkdir,readFile,writeFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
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
