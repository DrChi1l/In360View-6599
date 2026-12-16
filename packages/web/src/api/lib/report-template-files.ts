import { reportTemplateBase64Limit, reportTemplateReferenceLimit } from "../../shared/report-template";

const pdf = "application/pdf";
const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const invalid = () => new Error("Use a valid PDF or DOCX, up to 2 MB. Macro-enabled and embedded packages aren’t supported.");

function isPlainDocx(bytes:Buffer) {
  // Inspect only bounded ZIP central-directory filenames; never decompress or execute the document.
  if(bytes.length<22 || bytes.readUInt32LE(0)!==0x04034b50)return false;
  let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){
    if(bytes.readUInt32LE(i)===0x06054b50 && i+22+bytes.readUInt16LE(i+20)===bytes.length){end=i;break;}
  }
  if(end<0 || bytes.readUInt16LE(end+4)!==0 || bytes.readUInt16LE(end+6)!==0)return false;
  const count=bytes.readUInt16LE(end+10), offset=bytes.readUInt32LE(end+16);
  if(count===0 || count>500 || bytes.readUInt16LE(end+8)!==count || offset+bytes.readUInt32LE(end+12)!==end)return false;
  const seen=new Set<string>();
  let at=offset;
  for(let i=0;i<count;i++){
    if(at+46>end || bytes.readUInt32LE(at)!==0x02014b50 || (bytes.readUInt16LE(at+8)&1)!==0)return false;
    const n=bytes.readUInt16LE(at+28), x=bytes.readUInt16LE(at+30), comment=bytes.readUInt16LE(at+32);
    if(!n || at+46+n+x+comment>end)return false;
    const path=bytes.toString("utf8",at+46,at+46+n).toLowerCase();
    if(seen.has(path)||path.startsWith("/")||path.includes("\\")||path.split("/").includes("..")||/vba|(^|\/)embeddings\/|(^|\/)activex\//i.test(path))return false;
    seen.add(path);at+=46+n+x+comment;
  }
  return at===end && seen.has("[content_types].xml") && seen.has("word/document.xml");
}

export function parseReportTemplateReference(filename:string,base64:string){
  if(base64.length>reportTemplateBase64Limit||base64.length%4!==0||!/^[a-z0-9+/]+={0,2}$/i.test(base64))throw invalid();
  const bytes=Buffer.from(base64,"base64");
  if(!bytes.length||bytes.length>reportTemplateReferenceLimit)throw invalid();
  const name=filename.normalize("NFKC").replace(/[^\p{L}\p{N} ._()-]/gu," ").replace(/\s+/g," ").trim();
  if(!name || name.length>120 || name.startsWith("."))throw invalid();
  if(/\.pdf$/i.test(name) && /^%PDF-[12]\.[0-9]/.test(bytes.toString("ascii",0,8)) && /%%EOF\s*$/.test(bytes.subarray(-1024).toString("ascii")))return {name,bytes,type:pdf,extension:"pdf"};
  if(/\.docx$/i.test(name) && isPlainDocx(bytes))return {name,bytes,type:docx,extension:"docx"};
  throw invalid();
}
