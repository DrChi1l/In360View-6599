import {useEffect,useRef,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Sparkles,ImagePlus} from "lucide-react";
import {Button} from "./ui/button";
import {useMe} from "../queries/account";
import {client} from "../lib/api";
import {prepareReportImage} from "../lib/report-image";
import {enqueuePreparedPhoto,beginPhotoPreparation,endPhotoPreparation} from "../lib/photo-queue";
import {matchGuruItem,guruRoom} from "../lib/guru-sort";
import {ConditionPicker,CleanlinessPicker} from "./chip-picker";
import {alphabeticAssessmentItems,itemAssessmentStatus} from "../../shared/guru-assessments";

type Row={id:string;name:string;prepared:Awaited<ReturnType<typeof prepareReportImage>>;url:string;itemId:string;prediction?:string;error?:string;reviewed:boolean};
type Assessment={condition:string|null;cleanliness:string|null;notes:string|null};
type Item={id:string;name:string;condition?:string|null;cleanliness?:string|null;notes?:string|null};
type Props={reportId:string;roomId:string;roomName:string;items:readonly Item[];locked?:boolean;drafts:Record<string,Assessment>;photoCounts:Record<string,number>;onChangeAssessment:(id:string,patch:Partial<Assessment>)=>void;onSaveAssessments:()=>Promise<void>;savingAssessments:boolean;assessmentsDirty:boolean};
function base64(blob:Blob){return new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]);r.onerror=()=>reject(Error("Unable to read photo."));r.readAsDataURL(blob);});}
export function GuruPhotoSort({reportId,roomId,roomName,items,locked,drafts,photoCounts,onChangeAssessment,onSaveAssessments,savingAssessments,assessmentsDirty}:Props){
 const me=useMe(),admin=me.data?.role==="admin";
 const [expanded,setExpanded]=useState<string|null>(null);
 const [open,setOpen]=useState(false),[rows,setRows]=useState<Row[]>([]),[busy,setBusy]=useState(false),[remaining,setRemaining]=useState(0),[consent,setConsent]=useState(false),[message,setMessage]=useState("");
 const urls=useRef(new Set<string>());const input=useRef<HTMLInputElement>(null);const alive=useRef(true);
 const status=useQuery({queryKey:["guru-cloud-status",me.data?.id],queryFn:()=>client.guruTraining.cloudStatus(),enabled:open&&admin,staleTime:15000});
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;for(const u of urls.current)URL.revokeObjectURL(u);urls.current.clear();};},[]);
 useEffect(()=>{if(!rows.length&&!busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[rows.length,busy]);
 if(locked)return null;
 const photoRow=(r:Row)=><div key={r.id} className="flex items-start gap-3 border-t border-ink-100 py-3"><img src={r.url} alt="Photo to review" loading="lazy" decoding="async" className="size-16 shrink-0 rounded-md object-cover"/><div className="min-w-0 flex-1 space-y-2"><p className="truncate text-xs">{r.name}</p>{r.prediction&&<p className="text-xs text-brand-800">Guru: {r.prediction}</p>}{r.error&&<p className="text-xs text-danger">{r.error}</p>}<select aria-label="Assign photo to item" className="w-full rounded border border-ink-200 bg-white p-2 text-sm" value={r.itemId} disabled={busy} onChange={e=>{if(e.target.value)setExpanded(e.target.value);patch(r.id,{itemId:e.target.value,reviewed:true});}}><option value="">Room / section evidence</option>{items.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select><div className="flex flex-wrap items-center justify-between gap-2"><label className="flex min-h-8 items-center gap-2 text-xs"><input type="checkbox" checked={r.reviewed} disabled={busy} onChange={e=>{if(e.target.checked&&r.itemId){setExpanded(r.itemId);}patch(r.id,{reviewed:e.target.checked});}}/>Assignment reviewed</label><button type="button" className="min-h-8 text-xs text-danger underline" disabled={busy} onClick={()=>{forget(r.url);setRows(old=>old.filter(v=>v.id!==r.id));}}>Remove</button></div></div></div>;
 const forget=(u:string)=>{URL.revokeObjectURL(u);urls.current.delete(u);};
 const patch=(id:string,p:Partial<Row>)=>setRows(old=>old.map(r=>r.id===id?{...r,...p}:r));
 async function importFiles(files:File[]){
  if(busy||!files.length)return;setBusy(true);setConsent(false);setMessage("");const selected=files.slice(0,Math.max(0,30-rows.length));const errors:string[]=[];if(selected.length<files.length)errors.push("Maximum 30 photos per batch. Add the rest after saving this batch.");setRemaining(selected.length);
  try{for(const file of selected){try{const prepared=await prepareReportImage(file);if(!alive.current)return;const url=URL.createObjectURL(prepared.thumb);urls.current.add(url);setRows(old=>[...old,{id:crypto.randomUUID(),name:file.name,prepared,url,itemId:"",reviewed:false}]);}catch(e){errors.push(file.name+": "+(e instanceof Error?e.message:"Cannot prepare photo."));}finally{setRemaining(n=>Math.max(0,n-1));}}}finally{setBusy(false);setMessage(errors.join(" "));}
 }
 async function suggest(){
  if(busy||!admin||!consent)return;
  const allowance=Math.max(0,(status.data?.limit??0)-(status.data?.used??0));
  const batch=rows.filter(r=>!r.prediction&&!r.reviewed).slice(0,allowance);
  if(!batch.length){setMessage("No unreviewed photos within the remaining monthly AI allowance.");return;}
  setBusy(true);setConsent(false);setRemaining(batch.length);setMessage("");
  try{for(const r of batch){try{const result=await client.guruTraining.cloudSuggest({image:await base64(r.prepared.full),room:guruRoom(roomName),framing:"ambiguous",deidentified:true,allowMeteredRequest:true,referenceIds:[]});patch(r.id,{prediction:result.label,itemId:matchGuruItem(result.label,items),error:undefined,reviewed:false});}catch(e){patch(r.id,{error:e instanceof Error?e.message:"AI unavailable. Assign manually."});setMessage("AI stopped after an error. All photographs remain available for manual assignment.");break;}finally{setRemaining(n=>Math.max(0,n-1));}}}finally{setRemaining(0);setBusy(false);void status.refetch();}
 }
 async function save(){
  if(busy||savingAssessments||!rows.length||rows.some(r=>!r.reviewed))return;setBusy(true);setMessage("");
  if(assessmentsDirty){try{await onSaveAssessments();}catch(e){setBusy(false);setMessage(e instanceof Error?e.message:"Assessments could not be saved. Photos remain in review.");return;}}
  setRemaining(rows.length);beginPhotoPreparation(reportId,rows.length);let saved=0;
  try{for(const r of rows){try{if(r.itemId&&!items.some(i=>i.id===r.itemId))throw Error("Item no longer exists. Choose another item.");await enqueuePreparedPhoto(r.prepared,{reportId,roomId,itemId:r.itemId||null});saved++;forget(r.url);setRows(old=>old.filter(v=>v.id!==r.id));}catch(e){patch(r.id,{error:e instanceof Error?e.message:"Could not save this photo."});}finally{endPhotoPreparation(reportId);setRemaining(n=>Math.max(0,n-1));}}}finally{setBusy(false);setMessage(saved+" photo(s) saved to the local upload queue. Any failed photos remain below.");}
 }
 return <div className="mb-3 rounded-xl border border-brand-100 bg-white p-3">
 <Button type="button" variant="outline" className="w-full justify-start" onClick={()=>{if(open&&rows.length&&!window.confirm("Close the panel? Your selected photos will remain here until you save or remove them."))return;setOpen(v=>!v);}} aria-expanded={open}><Sparkles className="size-4"/>Guru Smart Photo Sorting</Button>
 {open&&<div className="mt-3 space-y-3"><p className="text-xs text-ink-700">Import a batch, review each intended item and save. Uncertain photos can stay as room or section evidence. Report image quality is unchanged.</p>
 <input ref={input} type="file" accept="image/*,.heic,.heif,.heics,.heifs" multiple hidden onChange={e=>{const files=Array.from(e.target.files??[]);e.target.value="";void importFiles(files);}}/>
 <Button type="button" variant="outline" disabled={busy||rows.length>=30} onClick={()=>input.current?.click()}><ImagePlus className="size-4"/>Choose photos ({rows.length}/30)</Button>
 {admin&&<div className="space-y-2 border-t border-ink-100 pt-3"><p className="text-xs text-ink-700">Optional hosted AI pilot: {status.data?.used??0}/{status.data?.limit??20} monthly attempts. Each photo may use metered credits. No automatic cloud transmission.</p><label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>I confirm these selected photos are de-identified, authorised for the hosted AI provider, and I accept potentially metered requests.</label><Button type="button" size="sm" disabled={busy||!rows.length||!consent||!status.data?.configured||status.data.used>=status.data.limit} onClick={()=>void suggest()}><Sparkles className="size-4"/>Suggest items with AI</Button></div>}
 {!admin&&<p className="text-xs text-ink-500">Hosted AI is currently restricted to the administrator pilot. Manual batch sorting is available.</p>}
 {busy&&<p role="status" className="text-sm text-brand-800">Processing · {remaining} remaining</p>}
 {message&&<p role="status" className="text-xs text-ink-700">{message}</p>}
 {rows.some(r=>!r.reviewed||!r.itemId)&&<section className="border-y border-ink-100 pt-2" aria-label="Photos to review"><h3 className="text-sm font-semibold text-ink-900">Photo review queue <span className="ml-1 text-xs font-normal text-ink-500">{rows.filter(r=>!r.reviewed).length} to review</span></h3><p className="mt-1 text-xs text-ink-500">Review suggestions and confirm where each photo belongs. Confirmed room-level evidence stays here.</p>{rows.filter(r=>!r.reviewed||!r.itemId).map(photoRow)}</section>}
 <section aria-label="Item assessments" className="space-y-2">
  <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-ink-900">{roomName} · Items</h3><span className="text-xs text-ink-500">{items.length} item{items.length===1?"":"s"}</span></div>
  <p className="text-xs text-ink-500">Open a row to record condition, cleanliness and comments. Only you assess the evidence; Guru does not set ratings.</p>
  <div className="overflow-hidden rounded-lg border border-ink-200">
  {alphabeticAssessmentItems(items).map((item,index)=>{
   const draft=drafts[item.id]??{condition:item.condition??null,cleanliness:item.cleanliness??null,notes:item.notes??""};
   const confirmed=rows.filter(r=>r.itemId===item.id&&r.reviewed);
   const awaiting=rows.filter(r=>r.itemId===item.id&&!r.reviewed).length;
   const status=itemAssessmentStatus(draft,photoCounts[item.id]??0,confirmed.length);
   const openRow=expanded===item.id;
   return <div key={item.id} className={index?"border-t border-ink-200":""}>
    <button type="button" aria-expanded={openRow} aria-controls={"guru-item-"+item.id} disabled={busy||savingAssessments} onClick={()=>setExpanded(openRow?null:item.id)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-brand-50">
     <span className="min-w-0 flex-1"><strong className="block text-sm text-ink-900">{item.name}</strong><span className="mt-1 block text-xs text-ink-600">{photoCounts[item.id]??0} saved · {confirmed.length} new{awaiting?" · "+awaiting+" to review":""}</span></span>
     <span className={"shrink-0 text-xs font-medium "+(status==="Assessed"?"text-green-700":status==="In progress"?"text-amber-700":"text-ink-500")}>{status}</span>
     <span aria-hidden="true" className="text-ink-500">{openRow?"−":"+"}</span>
    </button>
    {openRow&&<div id={"guru-item-"+item.id} className="space-y-3 border-t border-ink-100 bg-brand-50/30 p-3">
      <div className="grid gap-3">
       <ConditionPicker rectangular value={draft.condition} disabled={savingAssessments||busy} onChange={condition=>onChangeAssessment(item.id,{condition})}/>
       <CleanlinessPicker rectangular value={draft.cleanliness} disabled={savingAssessments||busy} onChange={cleanliness=>onChangeAssessment(item.id,{cleanliness})}/>
      </div>
      <label className="block space-y-1 text-xs font-semibold text-ink-700"><span>Inspection comments</span><textarea aria-label={item.name+" inspection comments"} disabled={savingAssessments||busy} maxLength={4000} rows={3} placeholder="Record observations you verified…" value={draft.notes??""} onChange={e=>onChangeAssessment(item.id,{notes:e.target.value})} className="block w-full rounded border border-ink-200 bg-white p-2 text-sm font-normal"/></label>
      {confirmed.map(photoRow)}
    </div>}
   </div>;
  })}
  {!items.length&&<p className="p-3 text-xs text-ink-500">No items in the room yet.</p>}
  </div>
  {items.length>0&&<Button type="button" variant="outline" className="w-full" disabled={!assessmentsDirty||busy||savingAssessments} onClick={()=>void onSaveAssessments().catch(()=>{/* Room editor displays the save error. */})}>{savingAssessments?"Saving…":"Save room assessments"}</Button>}
 </section>
 {rows.length>0&&<Button type="button" className="w-full" disabled={busy||savingAssessments||rows.some(r=>!r.reviewed)} onClick={()=>void save()}>Save reviewed photos{assessmentsDirty?" & assessments":""} ({rows.filter(r=>r.reviewed).length}/{rows.length})</Button>}
 <p className="text-xs text-ink-500">Save reviewed photos before leaving this room; pending assessments are saved at the same time. You can also save assessments independently. No ratings or damage claims are generated by Guru.</p></div>}</div>;
}
