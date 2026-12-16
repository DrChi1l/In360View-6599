import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { defaultReportTemplateConfig, reportTemplateConfigSchema, reportTemplatePresetStyling, type ReportTemplateConfig, type ReportTemplateType } from "../../shared/report-template";
import { ArrowDownToLine, FileText, ImageIcon, Plus, Upload, Check, LayoutTemplate } from "lucide-react";

const reports = {check_in:"Inventory & Check-In", check_out:"Check-Out Inspection", inventory_only:"Inventory Only", mid_term:"Mid-Term Inspection"} as const;
const presets = {
 signature:{name:"Atelier", subtitle:"Framed folio with a small diamond detail", mark:"◇"},
 editorial:{name:"Gallery", subtitle:"Asymmetric picture with a vertical accent", mark:"▧"},
 split:{name:"Forma", subtitle:"Split columns with an offset photo frame", mark:"◧"},
 ledger:{name:"Obsidian", subtitle:"Dark diagonal panel and floating photograph", mark:"◢"},
 panorama:{name:"Horizon", subtitle:"Full-width photograph and angled rule", mark:"▱"},
} as const;
const fonts = {sans:"Modern sans",serif:"Classic serif",mono:"Technical mono"} as const;
const fontStyles = {sans:"Arial, sans-serif",serif:"Georgia, serif",mono:"Courier New, monospace"};
export type StudioDraft = {name:string; reportType:ReportTemplateType; config:ReportTemplateConfig};
export type StudioTemplate = StudioDraft & {id:string; referenceName?:string|null};
export type ReportTemplateStudioProps={
 templates:StudioTemplate[];
 onSave:(draft:StudioDraft,id?:string)=>Promise<string>;
 onUpload:(file:File,id:string)=>Promise<void>;
 onDownloadReference?:(id:string)=>Promise<void>;
 onPreview:(draft:StudioDraft)=>Promise<void>;
 onArchive?:(id:string)=>Promise<void>;
 busy?:boolean;
 logoUrl?:string;
 photoUrl?:string;
 previewMode?:"pdf"|"print";
};
const fresh = ():StudioDraft=>({name:"",reportType:"check_in",config:{...defaultReportTemplateConfig}});
const control = "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-indigo-700";
function Field({label,children}:{label:string;children:ReactNode}) {
 return <label className="block space-y-1.5 text-sm font-semibold text-slate-800"><span>{label}</span>{children}</label>;
}
function Sketch({draft,logoUrl,photoUrl}:{draft:StudioDraft;logoUrl?:string;photoUrl?:string}) {
 const {config,reportType}=draft;
 const {preset,font,accent,photoFit,showCoverPhoto}=config;
 const tint={backgroundColor:`${accent}13`};
 const img=(extra:string)=>showCoverPhoto&&<img className={`block min-w-0 bg-stone-100 ${photoFit==="cover"?"object-cover":"object-contain"} ${extra}`} alt="Illustrative UK property frontage" src={photoUrl||"/images/template-studio-fictional-house.jpg"}/>;
 const info=(sizes:string,light=false)=><div className="min-w-0">
   <p className={`text-[8px] font-bold uppercase tracking-[.18em] ${light?"text-stone-200":"text-slate-600"}`}>Property condition report</p>
   <h2 className={`my-2 break-words font-bold leading-[1.05] tracking-tight ${light?"text-white":"text-slate-950"} ${sizes}`} style={{fontFamily:fontStyles[font]}}>{config.title.trim()||reports[reportType]}</h2>
   <p className={`break-words text-[10px] leading-relaxed ${light?"text-stone-200":"text-slate-600"}`}>Flat 2, Example Court · London</p>
 </div>;
 return <div className="mx-auto flex min-h-[360px] w-full max-w-[370px] flex-col gap-4 overflow-hidden border-t-4 bg-white p-5 shadow-xl sm:p-7" style={{borderColor:accent}}>
   <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
     <img src={logoUrl||"/images/logo-wordmark.png"} onError={e=>{if(e.currentTarget.getAttribute("src")!=="/images/logo-wordmark.png") e.currentTarget.src="/images/logo-wordmark.png";}} className="max-h-7 w-24 object-contain object-left" alt="Workspace logo"/>
     <span className="text-right text-[8px] font-semibold tracking-wide text-slate-600">REF DEMO-001</span>
   </div>
   {preset==="signature"&&<div className="border p-3 sm:p-4" style={{borderColor:accent,backgroundColor:"#faf7f0"}}>
      <div aria-hidden="true" className="mb-2 text-center text-sm leading-none" style={{color:accent}}>◆</div>
      {info("text-xl sm:text-[25px]")}{img("mx-auto mt-4 aspect-[1.6] w-[85%]")}
   </div>}
   {preset==="editorial"&&<div className="space-y-3">
     {showCoverPhoto&&<div className="relative mr-4 border-r pr-2" style={{borderColor:accent}}>
        {img("aspect-[1.52] w-full")}<span aria-hidden="true" className="absolute -right-[4px] top-1 size-2 rounded-full border bg-white" style={{borderColor:accent}}/>
        <span aria-hidden="true" className="absolute -right-[3px] bottom-0 size-1.5 rotate-45" style={{backgroundColor:accent}}/>
     </div>}
     {info("text-xl sm:text-[26px]")}
   </div>}
   {preset==="split"&&<div className={`relative isolate items-center gap-3 py-4 ${showCoverPhoto?"grid min-h-44 grid-cols-[.95fr_1.05fr]":""}`}>
      <div aria-hidden="true" className="absolute -inset-x-2 bottom-0 top-[72%] -z-10" style={tint}/>
      {info("text-lg sm:text-[23px]")}
      {showCoverPhoto&&<div className="relative isolate pl-1 pt-2">
        <div aria-hidden="true" className="absolute -right-2 left-6 top-0 h-full -z-10" style={tint}/>
        <div aria-hidden="true" className="absolute left-0 top-0 h-5 w-5 border-l border-t" style={{borderColor:accent}}/>
        {img("aspect-[.7] w-full")}
      </div>}
   </div>}
   {preset==="ledger"&&<div className="relative isolate -mx-5 px-5 pb-1 pt-5 sm:-mx-7 sm:px-7">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[#241d20]" style={{clipPath:showCoverPhoto?"polygon(0 0,100% 0,100% 78%,0 66%)":"none"}}/>
      <div aria-hidden="true" className="absolute left-0 top-0 size-7" style={{backgroundColor:accent,clipPath:"polygon(0 0,100% 0,0 100%)"}}/>
      <div className={showCoverPhoto?"":"pb-5"}>{info("text-xl sm:text-[25px]",true)}</div>
      {img("relative ml-auto mt-7 aspect-[1.65] w-4/5 border-4 border-white shadow-md")}
   </div>}
   {preset==="panorama"&&<div className="space-y-4">
      {showCoverPhoto&&<div className="relative -mx-5 sm:-mx-7">
        <div style={{clipPath:"polygon(0 0,100% 0,100% 93%,0 100%)"}}>{img("aspect-[1.95] w-full")}</div>
        <div aria-hidden="true" className="absolute bottom-0 h-[9%] w-full" style={{backgroundColor:accent,clipPath:"polygon(0 85%,100% 0,100% 20%,0 100%)"}}/>
      </div>}
      {info("text-2xl sm:text-[29px]")}
   </div>}
   <div className="grid grid-cols-2 gap-2 border-t px-0.5 pt-2 text-[9px] text-slate-700" style={{borderColor:accent}}>
     <div><b className="block">Inspection date</b>16 December 2026</div><div><b className="block">Prepared by</b>Example Inventories</div>
   </div>
   <div className="mt-auto border-t border-slate-200 pt-2 text-[8px] font-semibold uppercase tracking-widest text-slate-500">Illustrative preview · Not an issued report</div>
 </div>;
}
export function ReportTemplateStudio({templates,onSave,onUpload,onDownloadReference,onPreview,onArchive,busy=false,logoUrl,photoUrl,previewMode="pdf"}:ReportTemplateStudioProps) {
 const [draft,setDraft]=useState<StudioDraft>(fresh);
 const [selected,setSelected]=useState<string>();
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [running,setRunning]=useState(false);
 const [confirmArchive,setConfirmArchive]=useState(false);
 const inputRef=useRef<HTMLInputElement>(null);
 const jsonRef=useRef<HTMLInputElement>(null);
 const active=templates.find(t=>t.id===selected);
 const blocked=busy||running;
 const edit=<K extends keyof StudioDraft["config"],>(key:K,value:StudioDraft["config"][K])=>setDraft(d=>({...d,config:{...d.config,[key]:value}}));
 const choose = (id:string)=>{const t=templates.find(t=>t.id===id);setSelected(t?.id);setDraft(t?{name:t.name,reportType:t.reportType,config:{...t.config}}:fresh());setConfirmArchive(false);setNotice("");setError("");};
 const run=async(action:()=>Promise<void>,success:string)=>{setNotice("");setError("");setRunning(true);try{await action();setNotice(success);}catch(e){setError(e instanceof Error?e.message:"That action didn’t finish. Please try again.");}finally{setRunning(false);}};
 const submit=(e:FormEvent)=>{e.preventDefault();if(!draft.name.trim()||blocked)return;void run(async()=>{const id=await onSave({...draft,name:draft.name.trim(),config:{...draft.config,title:draft.config.title.trim()}},selected);setSelected(id);},"Template saved.");};
 return <section className="mx-auto max-w-7xl space-y-6 px-4 pb-12 pt-4 sm:px-6 lg:px-8" aria-labelledby="template-studio-title">
  <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#171242] px-6 py-7 text-white sm:px-8">
    <div><span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-indigo-200"><LayoutTemplate size={14}/> Workspace tools</span>
     <h1 id="template-studio-title" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Report template studio</h1>
     <p className="mt-2 max-w-2xl text-sm leading-relaxed text-indigo-100">Customise the cover for future reports. Evidence, signatures and existing issued PDFs stay unchanged.</p>
    </div>
    <button type="button" disabled={blocked} onClick={()=>choose("")} className="inline-flex items-center gap-2 rounded-xl border border-white/30 px-4 py-2.5 text-sm font-semibold hover:bg-white/10"><Plus size={17}/> New template</button>
  </header>
  <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(330px,.9fr)]">
    <form className="min-w-0 space-y-5 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" onSubmit={submit}>
      <fieldset disabled={blocked} className="min-w-0 space-y-5">
       <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your templates"><select className={control} value={selected||""} onChange={e=>choose(e.target.value)}><option value="">New template</option>{templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
        <Field label="Report type"><select className={control} value={draft.reportType} onChange={e=>setDraft(d=>({...d,reportType:e.target.value as StudioDraft["reportType"]}))}>{Object.entries(reports).map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></Field>
       </div>
       <Field label="Template name"><input required maxLength={80} placeholder="e.g. Standard agency check-in" className={control} value={draft.name} onChange={e=>setDraft(d=>({...d,name:e.target.value}))}/></Field>
       <fieldset><legend className="mb-2 text-sm font-semibold text-slate-900">Cover layout</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{Object.entries(presets).map(([id,p])=>{
         const checked=draft.config.preset===id;
         return <label key={id} className={`relative flex min-h-24 min-w-0 cursor-pointer flex-col gap-1 rounded-xl border px-2.5 py-2.5 focus-within:ring-2 focus-within:ring-indigo-700 ${checked?"border-indigo-700 bg-indigo-50":"border-slate-200 hover:border-indigo-400"}`}>
          <input type="radio" name="report-cover-layout" value={id} checked={checked} onChange={()=>{const preset=id as StudioDraft["config"]["preset"];setDraft(d=>({...d,config:{...d.config,preset,...reportTemplatePresetStyling[preset]}}));}} className="sr-only"/>
          <span className="flex items-center justify-between text-lg text-indigo-800" aria-hidden="true">{p.mark}{checked&&<Check size={15}/>}</span>
          <strong className="text-xs text-slate-900">{p.name}</strong><span className="text-[11px] leading-snug text-slate-600">{p.subtitle}</span>
         </label>;
        })}</div>
       </fieldset>
       <Field label="Cover title (optional)"><input maxLength={80} placeholder={reports[draft.reportType]} className={control} value={draft.config.title} onChange={e=>edit("title",e.target.value)}/></Field>
       <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title font"><select className={control} value={draft.config.font} onChange={e=>edit("font",e.target.value as StudioDraft["config"]["font"])}>{Object.entries(fonts).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label={`Accent colour (${draft.config.accent.toUpperCase()})`}><input className={`${control} h-11 p-1.5`} type="color" value={draft.config.accent} onChange={e=>edit("accent",e.target.value)}/></Field>
       </div>
       <div className="grid items-center gap-3 rounded-2xl border border-slate-200 p-3 sm:grid-cols-2">
        <label className="flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-800"><input type="checkbox" className="size-4 accent-indigo-700" checked={draft.config.showCoverPhoto} onChange={e=>edit("showCoverPhoto",e.target.checked)}/> Show cover photo</label>
        <Field label="Photo fit"><select disabled={!draft.config.showCoverPhoto} className={`${control} disabled:opacity-60`} value={draft.config.photoFit} onChange={e=>edit("photoFit",e.target.value as StudioDraft["config"]["photoFit"])}><option value="contain">Show whole photo</option><option value="cover">Fill frame (crops edges)</option></select></Field>
       </div>
       <div className="space-y-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><FileText size={16}/> Bring an existing template</h2>
        <p className="text-xs leading-relaxed text-slate-600">Attach a blank PDF or Word (.docx) reference (up to 2 MB), without customer information. It helps you recreate the design; it won’t replace the report or import fields automatically.</p>
        {active?.referenceName&&<p className="break-words text-xs font-medium text-slate-700">Attached: {active.referenceName}</p>}
        <input ref={inputRef} type="file" accept=".pdf,.docx" className="hidden" onChange={e=>{
          const file=e.target.files?.[0];e.target.value="";if(!file||!selected)return;
          void run(()=>onUpload(file,selected),"Reference attached.");
        }}/>
        <button type="button" disabled={!active} onClick={()=>inputRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-50"><Upload size={14}/> {active?.referenceName?"Replace reference":"Attach reference"}</button>
        {active?.referenceName&&onDownloadReference&&<button type="button" onClick={()=>void run(()=>onDownloadReference(active.id),"Reference downloaded.")} className="ml-2 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"><ArrowDownToLine size={14}/> Download reference</button>}
        {!active&&<p className="text-xs text-slate-600">Save and select this template to attach a file.</p>}
       </div>
       <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
        <input ref={jsonRef} type="file" accept=".json,application/json" className="hidden" onChange={e=>{
         const file=e.target.files?.[0];e.target.value="";if(!file)return;
         void run(async()=>{
          if(file.size>16*1024)throw new Error("Choose a template settings file smaller than 16 KB.");
          let data:unknown;
          try{data=JSON.parse(await file.text());}catch{throw new Error("This file is not valid JSON.");}
          const parsed=reportTemplateConfigSchema.safeParse(data);
          if(!parsed.success)throw new Error("These settings are not a valid In360View template.");
          setDraft(d=>({...d,config:parsed.data}));
         },"Settings loaded into the editor. Save to keep the changes.");
        }}/>
        <button type="button" onClick={()=>jsonRef.current?.click()} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">Import editable settings (.json)</button>
        <button type="button" onClick={()=>{
         const blob=new Blob([JSON.stringify(draft.config,null,2)],{type:"application/json"});
         const url=URL.createObjectURL(blob);
         const link=document.createElement("a");link.href=url;link.download="in360view-template-settings.json";link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
        }} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50">Export settings</button>
       </div>
       <div className="flex flex-wrap gap-2">
        <button className="rounded-xl bg-indigo-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800" type="submit">{selected?"Save changes":"Save template"}</button>
        <button className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 px-4 py-2.5 text-sm font-semibold text-indigo-950 hover:bg-indigo-50" type="button" onClick={()=>void run(()=>onPreview(draft),previewMode==="pdf"?"PDF preview generated.":"Print preview opened.")}><ArrowDownToLine size={16}/> {previewMode==="pdf"?"Preview PDF":"Print cover sketch"}</button>
        {active&&onArchive&&<button type="button" className="px-2.5 py-2 text-sm font-semibold text-red-800 underline-offset-2 hover:underline" onClick={()=>setConfirmArchive(true)}>Archive</button>}
       </div>
       {active&&onArchive&&confirmArchive&&<div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-950"><p>Remove this template from future selection? Previously issued PDFs will not change.</p><button type="button" className="font-semibold underline" onClick={()=>{void run(async()=>{await onArchive(active.id);choose("");},"Template archived.");}}>Confirm archive</button><button type="button" className="ml-3 font-semibold" onClick={()=>setConfirmArchive(false)}>Cancel</button></div>}
      </fieldset>
      <div role="status" aria-live="polite" className="text-sm font-medium text-emerald-800">{running?"Working…":notice}</div>{error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    </form>
    <aside className="min-w-0 rounded-3xl border border-indigo-100 bg-indigo-50 p-4 sm:p-6 lg:sticky lg:top-8">
      <h2 className="inline-flex items-center gap-2 text-base font-bold text-indigo-950"><ImageIcon size={17}/> Cover preview</h2>
      <p className="mb-4 mt-1 text-xs leading-relaxed text-slate-600">{previewMode==="pdf"?"Layout sketch with fictional data. Use Preview PDF to check the actual export before saving.":"Local layout sketch with fictional data. Printing makes a copy of this sketch, not a report export."}</p>
      <Sketch draft={draft} logoUrl={logoUrl} photoUrl={photoUrl}/>
    </aside>
  </div>
 </section>;
}
