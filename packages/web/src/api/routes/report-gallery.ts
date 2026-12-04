import type {Context} from "hono";
import {and,eq,isNull} from "drizzle-orm";
import {db} from "../database";
import {reportPhotoGalleries as galleries,reports} from "../database/schema";
import {galleryHash} from "../lib/report-gallery";
import {presignGet} from "../lib/s3";
import {escapeHtml as e} from "../lib/email";
import type {GalleryFolder} from "../lib/gallery-manifest";

const css="*{box-sizing:border-box}body{margin:0;background:#f6f5fa;color:#17132c;font:15px/1.55 system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:24px}header{background:white;border-bottom:1px solid #e6e3ed;padding:20px 24px;color:#12065c;font-weight:750;font-size:20px}h1{font-size:26px;line-height:1.25;margin:12px 0}h2{font-size:19px}a{color:#12065c}nav{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}nav a,.button{display:inline-block;padding:9px 14px;background:white;border:1px solid #dcd9e8;border-radius:8px;text-decoration:none;font-weight:600}nav a.active{background:#12065c;color:white}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px}.tile{background:white;border:1px solid #e5e1ee;border-radius:10px;overflow:hidden;text-decoration:none}.tile img{width:100%;height:160px;object-fit:contain;background:#efedf5;display:block}.tile span{display:block;padding:9px;overflow-wrap:anywhere;font-size:13px}.full{display:block;max-width:100%;max-height:80vh;object-fit:contain;margin:16px auto;background:#fff}.muted{color:#68637c;font-size:13px}footer{margin:24px 0;color:#68637c;font-size:12px}@media(max-width:480px){main{padding:14px}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.tile img{height:130px}}";
function headers(c:Context){c.header("Cache-Control","private, no-store");c.header("Referrer-Policy","no-referrer");c.header("X-Robots-Tag","noindex, nofollow, noarchive");c.header("X-Content-Type-Options","nosniff");c.header("Content-Security-Policy","default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");}
function html(body:string){return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>In360View | Report photo gallery</title><style>"+css+"</style></head><body><header>In360View · Photographic evidence</header><main>"+body+"<footer>Private report gallery · Share only with authorised recipients. Images reflect the evidence recorded in this export.</footer></main></body></html>";}
const href=(folder:string,page=1)=>"?folder="+encodeURIComponent(folder)+"&page="+page;
const photoHref=(id:string)=>"?photo="+encodeURIComponent(id);
function foldersNav(folders:GalleryFolder[],active?:string){return "<nav aria-label=\"Report folders\"><a href=\"?\">All rooms</a>"+folders.map(f=>"<a "+(active===f.id?"class=\"active\" aria-current=\"page\" ":"")+"href=\""+e(href(f.id))+"\">"+e(f.name)+" ("+f.images.length+")</a>").join("")+"</nav>";}
export async function reportGallery(c:Context){
 headers(c);
 const token=c.req.param("token")??"";
 if(!/^[a-f0-9]{64}$/.test(token))return c.html(html("<h1>Gallery unavailable</h1><p>This private link is invalid or no longer available.</p>"),404);
 const [row]=await db.select({manifest:galleries.manifest}).from(galleries).innerJoin(reports,eq(reports.id,galleries.reportId)).where(and(eq(galleries.id,galleryHash(token)),isNull(galleries.revokedAt))).limit(1);
 if(!row||row.manifest.version!==1)return c.html(html("<h1>Gallery unavailable</h1><p>This private link is invalid or has been revoked. Contact the report provider.</p>"),404);
 const {reference,folders}=row.manifest;
 const heading="<p class=\"muted\">Report "+e(reference)+"</p>";
 const id=c.req.query("photo");
 if(id){
  const folder=folders.find(f=>f.images.some(p=>p.id===id));
  const index=folder?.images.findIndex(p=>p.id===id)??-1;
  if(!folder||index<0)return c.html(html(heading+"<h1>Photograph unavailable</h1>"+foldersNav(folders)),404);
  const p=folder.images[index];
  const url=await presignGet(p.storageKey,300);
  return c.html(html(heading+"<h1>"+e(folder.name)+"</h1>"+foldersNav(folders,folder.id)+"<p><a href=\""+e(href(folder.id,Math.floor(index/36)+1))+"\">Back to folder</a> · Photograph "+(index+1)+" of "+folder.images.length+"</p><h2>"+e(p.label)+"</h2><a href=\""+e(url)+"\" target=\"_blank\" rel=\"noreferrer\"><img class=\"full\" src=\""+e(url)+"\" alt=\""+e(p.label)+"\"></a><p><a class=\"button\" href=\""+e(url)+"\" target=\"_blank\" rel=\"noreferrer\">Open full stored resolution / zoom</a></p><nav>"+(index>0?"<a href=\""+e(photoHref(folder.images[index-1].id))+"\">Previous</a>":"")+(index+1<folder.images.length?"<a href=\""+e(photoHref(folder.images[index+1].id))+"\">Next</a>":"")+"</nav>"));
 }
 const folder=folders.find(f=>f.id===c.req.query("folder"));
 if(!folder)return c.html(html(heading+"<h1>Photo gallery</h1><p>Select a room or evidence folder to view its photographs.</p>"+foldersNav(folders)+"<div class=\"grid\">"+folders.map(f=>"<a class=\"tile\" href=\""+e(href(f.id))+"\"><span><strong>"+e(f.name)+"</strong><br>"+f.images.length+" photographs</span></a>").join("")+"</div>"));
 const pages=Math.max(1,Math.ceil(folder.images.length/36)),raw=Number(c.req.query("page")??1);
 const page=Number.isSafeInteger(raw)?Math.max(1,Math.min(pages,raw)):1;
 const tiles=await Promise.all(folder.images.slice((page-1)*36,page*36).map(async p=>{
  const url=await presignGet(p.thumbKey??p.storageKey,300);
  return "<a class=\"tile\" href=\""+e(photoHref(p.id))+"\"><img loading=\"lazy\" decoding=\"async\" src=\""+e(url)+"\" alt=\""+e(p.label)+"\"><span>"+e(p.label)+"</span></a>";
 }));
 return c.html(html(heading+"<h1>"+e(folder.name)+"</h1>"+foldersNav(folders,folder.id)+"<p>"+folder.images.length+" photographs · Page "+page+" of "+pages+"</p><div class=\"grid\">"+tiles.join("")+"</div><nav>"+(page>1?"<a href=\""+e(href(folder.id,page-1))+"\">Previous page</a>":"")+(page<pages?"<a href=\""+e(href(folder.id,page+1))+"\">Next page</a>":"")+"</nav>"));
}
