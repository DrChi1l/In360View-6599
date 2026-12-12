import { PUBLIC_UK_ONLY, publicUkPriceBand } from "../src/web/lib/public-market";
import { mkdir,readFile,writeFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { UK_RATES, AREA_LABELS } from "../src/api/lib/pricing";
import assert from "node:assert/strict";
import sharp from "sharp";

// Public demos are approved fictional assets, separate from the live report generator.
const out=new URL("../public/samples/",import.meta.url);
await mkdir(out,{recursive:true});
const logo=await readFile(new URL("../public/images/logo-wordmark.png",import.meta.url));
for(const [file,pages] of [["check-in",11],["mid-term",17],["check-out",9]] as const){
 const bytes=await readFile(new URL("./samples/approved-"+file+".pdf",import.meta.url));
 const pdf=await PDFDocument.load(bytes);
 assert.equal(pdf.getPageCount(),pages);
 await writeFile(new URL(file+".pdf",out),bytes);
 console.log("Approved illustrated sample copied:",file,pages,"pages",bytes.length,"bytes");
}

// Regenerate the downloadable tariff from the same source used by booking and invoicing.
const tariff=await PDFDocument.create();const page=tariff.addPage([595.28,841.89]);const regular=await tariff.embedFont(StandardFonts.Helvetica),bold=await tariff.embedFont(StandardFonts.HelveticaBold);const ink=rgb(.07,.024,.361),grey=rgb(.28,.30,.34);const brandImage=await tariff.embedPng(logo);const brandSize=brandImage.scaleToFit(155,50);page.drawImage(brandImage,{x:44,y:800-brandSize.height,...brandSize});const write=(s:string,x:number,y:number,size=11,b=false,colour=grey)=>page.drawText(s,{x,y,size,font:b?bold:regular,color:colour});write("UK PRICE LIST",44,725,29,true,ink);write("Inventories • Inspections • Reports",44,701,11);if(PUBLIC_UK_ONLY){
 write("Guide prices. We confirm your quote using the property address.",44,668,11);
 page.drawRectangle({x:44,y:602,width:507,height:34,color:ink});
 write("Service",56,615,11,true,rgb(1,1,1));write("Up to 4 bedrooms",284,615,10,true,rgb(1,1,1));write("5 bedrooms",446,615,10,true,rgb(1,1,1));
 let y=575;
 for(const [key,label] of [["check_in","Check-in inventory"],["inventory_only","Inventory Only"],["check_out","Check-out inventory"],["mid_term","Mid-term inspection"]] as const){
  write(label,56,y,12,true,ink);write(publicUkPriceBand(key,4),310,y,11);write(publicUkPriceBand(key,5),451,y,11);
  page.drawLine({start:{x:44,y:y-15},end:{x:551,y:y-15},thickness:.6,color:rgb(.85,.85,.88)});
  y-=48;
 }
 write("Portfolios, six or more bedrooms and special requirements",44,355,13,true,ink);
 write("Send an enquiry for a tailored quote and availability.",44,332,11);
}else{let y=663;for(const area of Object.keys(UK_RATES) as (keyof typeof UK_RATES)[]){page.drawRectangle({x:44,y:y-9,width:507,height:30,color:ink});write(AREA_LABELS[area],56,y,14,true,rgb(1,1,1));y-=33;write("Service",56,y,10,true);write("Up to 4 bedrooms",310,y,10,true);write("5 bedrooms",460,y,10,true);for(const [key,label] of [["check_in","Check-In Inventory"],["inventory_only","Inventory Only"],["check_out","Check-Out Inventory"]] as const){y-=27;page.drawLine({start:{x:44,y:y-8},end:{x:551,y:y-8},thickness:.5,color:rgb(.85,.85,.88)});write(label,56,y,11,key==="inventory_only",ink);write("£"+UK_RATES[area][key][0],350,y,11,true,ink);write("£"+UK_RATES[area][key][1],480,y,11,true,ink);}y-=50;}write("Mid-Term Inspection: £50",44,y,14,true,ink);write("Mid-term packages from £25 depending on location and booking.",44,y-24,10);write("Six or more bedrooms and special requirements: quote on request.",44,y-42,10);}write("www.in360view.co.uk",44,35,10,true,ink);await writeFile(new URL("../public/in360view-price-list.pdf",import.meta.url),await tariff.save());console.log("UK tariff PDF regenerated from agreed rates");

// Social preview: use the original brand artwork, Poppins and a real UK residential photograph.
// The JPEG is generated locally before Vite copies public assets; no external requests at runtime.
const socialRoot=new URL("../public/",import.meta.url);
const socialFont=new URL("./fonts/Poppins-SemiBold.ttf",import.meta.url).pathname;
// Use the checked-in festive British village artwork, already deployed successfully.
const socialPhoto=await sharp(await readFile(new URL("./images/christmas-night.webp",socialRoot))).rotate().resize(660,630,{fit:"cover",position:"centre"}).jpeg({quality:92}).toBuffer();
const socialLogo=await sharp(logo).trim({background:"#ffffff",threshold:10}).resize({width:438,withoutEnlargement:true}).png().toBuffer();
const logoMeta=await sharp(socialLogo).metadata();
const socialText=async(text:string,width:number,height:number,size:number,colour:string)=>sharp({text:{text:`<span foreground="${colour}">${text}</span>`,font:`Poppins SemiBold ${size}`,fontfile:socialFont,width,height,align:"centre",rgba:true}}).png().toBuffer();
const title1=await socialText("Property inventories",454,53,38,"#12065c");
const title2=await socialText("&amp; inspections",454,53,38,"#12065c");
const sub=await socialText(PUBLIC_UK_ONLY?"Every detail on record.":"United Kingdom  ·  Spain",440,32,21,"#12065c");
const domain=await socialText("in360view.co.uk",410,32,22,"#ffffff");
const panel=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><linearGradient id="fade"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="542" height="630" fill="white"/><rect x="540" width="115" height="630" fill="url(#fade)"/><rect x="67" y="334" width="75" height="4" rx="2" fill="#00afc8"/><rect x="147" y="334" width="75" height="4" rx="2" fill="#f5c449"/><rect x="227" y="334" width="75" height="4" rx="2" fill="#d81b60"/><rect x="66" y="478" width="410" height="68" rx="9" fill="#12065c"/></svg>`);
const socialJpeg=await sharp({create:{width:1200,height:630,channels:3,background:"#ffffff"}}).composite([{input:socialPhoto,left:540,top:0},{input:panel,left:0,top:0},{input:socialLogo,left:66,top:86},{input:title1,left:51,top:212},{input:title2,left:51,top:268},{input:sub,left:58,top:367},{input:domain,left:66,top:496}]).jpeg({quality:88,mozjpeg:true}).toBuffer();
const shareMeta=await sharp(socialJpeg).metadata();assert.equal(shareMeta.width,1200);assert.equal(shareMeta.height,630);assert.ok(socialJpeg.length<500000);await writeFile(new URL("share-in360view-v3.jpg",socialRoot),socialJpeg);await writeFile(new URL("share-in360view-v4.jpg",socialRoot),socialJpeg);console.log("Branded social preview generated",socialJpeg.length,"bytes",logoMeta.width,logoMeta.height);
