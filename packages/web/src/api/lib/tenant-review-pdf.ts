import { PDFDocument,StandardFonts,rgb } from "pdf-lib";
import { getObjectBytes } from "./s3";
import type { SubmittedTenantReview } from "./tenant-review";
export async function buildReviewedPdf(original:Uint8Array,review:SubmittedTenantReview,read= getObjectBytes){
 const doc=await PDFDocument.load(original);
 const font=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 const navy=rgb(.07,.024,.36);
 let page=doc.addPage([595.28,841.89]),y=780;
 function ensure(h:number){if(y-h<55){page=doc.addPage([595.28,841.89]);y=780;}}
 function text(value:string,strong=false,size=10){
   const f=strong?bold:font;
   // Preserve unsupported characters as explicit Unicode code points rather than dropping evidence.
   const safe=Array.from(value).map(c=>{if(c==="\n")return c;try{f.encodeText(c);return c;}catch{return "[U+"+c.codePointAt(0)!.toString(16).toUpperCase()+"]";}}).join("");
   for(const para of safe.split("\n")){
     let line="";
     for(const char of para){if(f.widthOfTextAtSize(line+char,size)>500){ensure(15);page.drawText(line,{x:45,y,size,font:f,color:navy});y-=15;line="";}line+=char;}
     ensure(15);page.drawText(line,{x:45,y,size,font:f,color:navy});y-=15;
   }y-=5;
 }
 async function picture(key:string|null){
   const bytes=key?await read(key):null;
   if(!bytes){text("Image unavailable — consult the original submission.");return;}
   let img;try{img=await doc.embedPng(bytes);}catch{try{img=await doc.embedJpg(bytes);}catch{text("Image could not be embedded.");return;}}
   const size=img.scaleToFit(460,210);ensure(size.height+15);page.drawImage(img,{x:45,y:y-size.height,...size});y-=size.height+12;
 }
 text("Tenant review & staff decisions",true,19);
 text("Supplementary record. The preceding PDF is the available inspection document. The tenant signed the shared snapshot, identified below; this appendix does not certify that later report revisions match that snapshot.");
 text("Snapshot SHA-256: "+review.snapshotHash);
 text("Tenant: "+review.name+" · Submitted: "+review.submittedAt,true);
 text("Approval: "+(review.approval==="approved"?"Approved":review.approval==="with_observations"?"Signed with observations":"Signed response"));
 text(review.declaration);await picture(review.signatureKey);
 for(const g of review.groups){ensure(80);text(g.label,true,13);for(const c of g.comments)text("Tenant: "+c);
 for(const p of g.photos){text("Tenant photograph: "+p.caption);await picture(p.storageKey);}
 for(const d of g.history){text((d.decision==="accepted"?"Accepted":"Not accepted")+" — "+d.reviewer+" — "+d.at,true);if(d.comment)text(d.comment);}
 }
 return doc.save();
}
