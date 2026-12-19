import {useEffect,useRef,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Sparkles,ImagePlus} from "lucide-react";
import {Button} from "./ui/button";
import {useMe} from "../queries/account";
import {client} from "../lib/api";
import {prepareReportImage} from "../lib/report-image";
import {enqueuePreparedPhoto,beginPhotoPreparation,endPhotoPreparation} from "../lib/photo-queue";
import {matchGuruItem,guruRoom} from "../lib/guru-sort";

type Row={id:string;name:string;prepared:Awaited<ReturnType<typeof prepareReportImage>>;url:string;itemId:string;prediction?:string;error?:string;reviewed:boolean};
type Props={reportId:string;roomId:string;roomName:string;items:readonly {id:string;name:string}[];locked?:boolean};
function base64(blob:Blob){return new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]);r.onerror=()=>reject(Error("Unable to read photo."));r.readAsDataURL(blob);});}
export function GuruPhotoSort({reportId,roomId,roomName,items,locked}:Props){
 const me=useMe(),admin=me.data?.role==="admin";
 const [open,setOpen]=useState(false),[rows,setRows]=useState<Row[]>([]),[busy,setBusy]=useState(false),[remaining,setRemaining]=useState(0),[consent,setConsent]=useState(false),[message,setMessage]=useState("");
 const urls=useRef(new Set<string>());const input=useRef<HTMLInputElement>(null);const alive=useRef(true);
 const status=useQuery({queryKey:["guru-cloud-status",me.data?.id],queryFn:()=>client.guruTraining.cloudStatus(),enabled:open&&admin,staleTime:15000});
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;for(const u of urls.current)URL.revokeObjectURL(u);urls.current.clear();};},[]);
 useEffect(()=>{if(!rows.length&&!busy)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[rows.length,busy]);
 if(locked)return null;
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
  if(busy||!rows.length||rows.some(r=>!r.reviewed))return;setBusy(true);setMessage("");setRemaining(rows.length);beginPhotoPreparation(reportId,rows.length);let saved=0;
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
 {rows.map(r=><div key={r.id} className="flex items-start gap-3 rounded-lg border border-ink-100 p-2"><img src={r.url} alt="Photo to review" loading="lazy" decoding="async" className="size-20 shrink-0 rounded object-cover"/><div className="min-w-0 flex-1 space-y-2"><p className="truncate text-xs">{r.name}</p>{r.prediction&&<p className="text-xs text-brand-800">Guru: {r.prediction}</p>}{r.error&&<p className="text-xs text-danger">{r.error}</p>}<select aria-label="Assign photo to item" className="w-full rounded border border-ink-200 p-2 text-sm" value={r.itemId} disabled={busy} onChange={e=>patch(r.id,{itemId:e.target.value,reviewed:true})}><option value="">Room / section evidence</option>{items.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={r.reviewed} disabled={busy} onChange={e=>patch(r.id,{reviewed:e.target.checked})}/>Assignment reviewed</label><button type="button" className="text-xs underline" disabled={busy} onClick={()=>{forget(r.url);setRows(old=>old.filter(v=>v.id!==r.id));}}>Remove</button></div></div>)}
 {rows.length>0&&<Button type="button" className="w-full" disabled={busy||rows.some(r=>!r.reviewed)} onClick={()=>void save()}>Save reviewed photos ({rows.filter(r=>r.reviewed).length}/{rows.length})</Button>}
 <p className="text-xs text-ink-500">Save before leaving this room. No report ratings or damage claims are generated.</p></div>}</div>;
}
