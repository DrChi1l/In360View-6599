import {createHash,randomBytes} from "node:crypto";
import {db} from "../database";
import {reportPhotoGalleries} from "../database/schema";
import type {PdfReportData} from "./pdf";
import {buildGalleryManifest} from "./gallery-manifest";
export const galleryHash=(token:string)=>createHash("sha256").update(token).digest("hex");
export function prepareReportGallery(data:PdfReportData){
 const manifest=buildGalleryManifest(data);
 if(!manifest.folders.length)return null;
 const token=randomBytes(32).toString("hex");
 // Production recipient links always use the public branded domain, never a preview deployment.
 const base=process.env.VERCEL_ENV==="production"?"https://www.in360view.co.uk":(process.env.WEBSITE_URL||"https://www.in360view.co.uk").replace(/\/+$/,"");
 return {url:base+"/api/report-gallery/"+token,row:{id:galleryHash(token),reportId:data.report.id,manifest}};
}
export async function persistReportGallery(gallery:ReturnType<typeof prepareReportGallery>,writer:Pick<typeof db,"insert">=db){
 if(gallery)await writer.insert(reportPhotoGalleries).values(gallery.row);
}
