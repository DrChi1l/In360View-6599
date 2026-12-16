/** Offline review adapter only. It is not imported by the app or published. */
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { ReportTemplateStudio, type StudioTemplate } from "../src/web/pages/report-template-studio";

declare const __REVIEW_LOGO__: string;
declare const __REVIEW_HOUSE__: string;

const storageKey="in360view-template-design-review-v1";
function App(){
  const [rows,setRows]=useState<StudioTemplate[]>(()=>{
    try{const saved=window.localStorage.getItem(storageKey);return saved?JSON.parse(saved):[];}catch{return [];}
  });
  const [refs,setRefs]=useState<Record<string,File>>({});
  function update(next:StudioTemplate[]){
    setRows(next);
    // Only settings are held locally; attached reference bytes are never persisted or transmitted by the review.
    try{window.localStorage.setItem(storageKey,JSON.stringify(next.map(t=>({...t,referenceName:null}))));}catch{/* private browser mode */}
  }
  function temporaryDownload(file:File){
    const url=URL.createObjectURL(file);
    const a=document.createElement("a");a.href=url;a.download=file.name;a.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
  }
  return <main className="mx-auto max-w-7xl px-4 py-8 sm:px-8">
    <header className="review-header mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
      <img src={__REVIEW_LOGO__} alt="In360View" className="max-h-9 w-36 object-contain object-left" />
      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-900">Private design review</span>
    </header>
    <p className="review-header mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">Open this file in a browser. Make changes freely: it uses fictional details, does not sign in, and sends nothing to In360View. Reference files are held only while this page is open. The print proof is a visual sketch; the supplied PDFs are actual report exports.</p>
    <ReportTemplateStudio templates={rows} logoUrl={__REVIEW_LOGO__} photoUrl={__REVIEW_HOUSE__} previewMode="print"
      onSave={async(draft,id)=>{const newId=id??crypto.randomUUID();const row={...draft,id:newId,referenceName:refs[newId]?.name??null};update([row,...rows.filter(t=>t.id!==newId)]);return newId;}}
      onUpload={async(file,id)=>{
        if(!/\.(pdf|docx)$/i.test(file.name)||file.size>2*1024*1024)throw new Error("Use a blank PDF or DOCX up to 2 MB.");
        setRefs(old=>({...old,[id]:file}));update(rows.map(t=>t.id===id?{...t,referenceName:file.name}:t));
      }}
      onDownloadReference={async id=>{if(!refs[id])throw new Error("Reference isn’t in this review session.");temporaryDownload(refs[id]);}}
      onArchive={async id=>{setRefs(old=>{const next={...old};delete next[id];return next;});update(rows.filter(t=>t.id!==id));}}
      onPreview={async()=>{window.print();}}
    />
  </main>;
}
createRoot(document.getElementById("app")!).render(<App/>);
