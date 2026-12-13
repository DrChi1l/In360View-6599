import {GuruPcPilot} from "../components/guru-pc-pilot";
import {useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {AppShell} from "../components/app-shell";
import {Card} from "../components/ui/field";
import {Button} from "../components/ui/button";
import {Loading,ErrorNote} from "../components/empty-state";
import {useMe} from "../queries/account";
import {client} from "../lib/api";
import {GURU_LABELS,GURU_ROOMS,groupSplit,guruGroupSchema,guruExampleSchema,guruExampleErrors} from "../../api/lib/guru-training";

const field="w-full rounded-lg border border-ink-200 bg-white p-3 text-sm text-ink-900";
async function readPhoto(file:File){
 if(file.size>30_000_000)throw Error("Choose a photograph under 30 MB.");
 let source=file;
 if(/heic|heif/i.test(file.type)||/\.hei[cf]$/i.test(file.name)){
  const {heicTo}=await import("heic-to");
  const blob=await heicTo({blob:file,type:"image/jpeg",quality:.85});
  source=new File([blob],"photo.jpg",{type:"image/jpeg"});
 }
 const url=URL.createObjectURL(source);
 try{
  const img=new Image();img.src=url;await img.decode();
  const scale=Math.min(1,1280/Math.max(img.width,img.height));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Photo processing unavailable.");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  let encoded=canvas.toDataURL("image/jpeg",.82);
  for(let quality=.72;encoded.length>1_900_000&&quality>=.32;quality-=.1)encoded=canvas.toDataURL("image/jpeg",quality);
  if(!encoded.startsWith("data:image/jpeg;base64,")||encoded.length>1_900_000)throw Error("Could not prepare this photograph. Try a smaller JPEG.");
  return encoded.split(",")[1];
 }finally{URL.revokeObjectURL(url);}
}
export default function GuruTraining(){
 const me=useMe();const admin=me.data?.role==="admin";
 const q=useQuery({queryKey:["guru-training",me.data?.id],queryFn:()=>client.guruTraining.list(),enabled:admin,staleTime:0});
 const cloud=useQuery({queryKey:["guru-cloud-status",me.data?.id],queryFn:()=>client.guruTraining.cloudStatus(),enabled:admin,staleTime:0});
 const [cloudConsent,setCloudConsent]=useState(false),[selectedRefs,setSelectedRefs]=useState<string[]>([]),[prediction,setPrediction]=useState("");
 const cache=useQueryClient();const refresh=()=>cache.invalidateQueries({queryKey:["guru-training",me.data?.id]});
 const [group,setGroup]=useState(""),[room,setRoom]=useState<typeof GURU_ROOMS[number]>("Kitchen"),[label,setLabel]=useState<typeof GURU_LABELS[number]>("Door handle"),[framing,setFraming]=useState<"overview"|"detail"|"ambiguous">("detail"),[description,setDescription]=useState(""),[image,setImage]=useState(""),[permission,setPermission]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[filter,setFilter]=useState("all"),[view,setView]=useState<{id:string;image:string}|null>(null);
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError("");setNotice("");try{await fn();}catch(e){setError(e instanceof Error?e.message:"Something went wrong.");}finally{setBusy(false);}};
 const groupResult=guruGroupSchema.safeParse(group);
 const add=()=>run(async()=>{const payload={propertyGroup:group,room,label,description,framing,image,permission};const parsed=guruExampleSchema.safeParse(payload);if(!parsed.success)throw Error(guruExampleErrors(payload)??"Check the form fields.");const result=await client.guruTraining.create(parsed.data);setImage("");setDescription("");setPermission(false);setCloudConsent(false);setSelectedRefs([]);setPrediction("");setNotice("Example saved to "+(result.split==="test"?"held-out test":"training")+" library.");await refresh();});
 if(me.isPending||me.isLoading)return <AppShell title="Guru Training Centre" back="/account"><Loading/></AppShell>;
 if(!admin)return <AppShell title="Guru Training Centre" back="/account"><ErrorNote error={new Error("Administrator access required.")}/></AppShell>;
 const d=q.data;
 const pct=(v:number)=>d?.tested?Math.round(v/d.tested*100)+"%":"—";
 return <AppShell title="Guru Training Centre" subtitle="Private examples and held-out evaluation" back="/guru-management">
 <div className="space-y-4">
 {me.data?.id&&<GuruPcPilot owner={me.data.id}/>}
 <Card className="p-4"><p className="text-xs font-semibold uppercase tracking-wider text-brand-800">Teach · Test · Improve</p><h2 className="mt-2 text-xl font-semibold">Build your private inventory knowledge library</h2><p className="mt-2 text-sm text-ink-700">Capture photos from your phone. Use only images you have permission to use for model development; remove faces, addresses, documents and other identifying details before uploading. No customer reports are imported automatically. These examples are not model-weight training.</p></Card>
 <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Training photos",d?.trainCount??"—"],["Held-out photos",d?.testCount??"—"],["Baseline",pct(d?.baselineCorrect??0)],["With examples",pct(d?.assistedCorrect??0)]].map(([name,value])=><Card key={name} className="p-4"><p className="text-xs text-ink-500">{name}</p><p className="mt-1 text-2xl font-semibold text-brand-800">{value}</p></Card>)}</div>
 <Card className="p-4 space-y-3"><h2 className="font-semibold">Add an approved example</h2>
 <label className="block text-sm font-medium">Anonymous property group<input className={field+" mt-1"} value={group} onChange={e=>setGroup(e.target.value)} placeholder="e.g. property-001" maxLength={40}/></label>
 <Button type="button" variant="outline" size="sm" disabled={busy} onClick={()=>setGroup("property-"+crypto.randomUUID().slice(0,8))}>Generate new property code</Button>
 <p className="text-xs text-ink-500">Reuse the same anonymous code for every photo of the same property. Spaces are automatically converted to hyphens. Partition: {groupResult.success?groupSplit(groupResult.data)==="test"?"held-out test":"training":"enter a valid code"}. Never use an address.</p>
 {group.trim()&&!groupResult.success&&<p role="alert" className="text-xs text-red-700">{groupResult.error.issues[0]?.message}</p>}
 <label className="block text-sm font-medium">Room<select className={field+" mt-1"} value={room} onChange={e=>setRoom(e.target.value as typeof room)}>{GURU_ROOMS.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
 <label className="block text-sm font-medium">Correct intended item<select className={field+" mt-1"} value={label} onChange={e=>setLabel(e.target.value as typeof label)}>{GURU_LABELS.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
 <label className="block text-sm font-medium">Framing<select className={field+" mt-1"} value={framing} onChange={e=>setFraming(e.target.value as typeof framing)}><option value="detail">Detail / close-up</option><option value="overview">Overview</option><option value="ambiguous">Ambiguous / uncertain</option></select></label>
 <label className="block text-sm font-medium">Approved wording / visible observations<textarea className={field+" mt-1"} rows={3} maxLength={1500} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Use your preferred inventory terminology. Do not infer functionality or liability."/></label>
 <label className="block text-sm font-medium">Take or choose a photo<input type="file" accept="image/*,.heic,.heif" className={field+" mt-1"} disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void run(async()=>{setPrediction("");setCloudConsent(false);setSelectedRefs([]);setPermission(false);setImage("");setImage(await readPhoto(file));});}}/></label>
 {image&&<img alt="Photo to label" src={"data:image/jpeg;base64,"+image} className="max-h-64 w-full rounded-lg object-contain bg-ink-100"/>}
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)} className="mt-1"/>I have permission to use this image for AI development and have removed identifying content.</label>
 <details className="rounded-lg border border-ink-200 p-3 space-y-3"><summary className="cursor-pointer font-semibold text-sm">Optional cloud photo suggestion</summary>
 <p className="text-xs text-ink-700 mt-2">Vercel AI Gateway · {cloud.data?.model??"Qwen vision"} · {cloud.data?.used??0}/{cloud.data?.limit??20} monthly pilot requests. Not an Ollama server. Each request may be metered; check your Gateway credits first. No automatic cloud calls.</p>
 <p className="text-xs text-ink-700">Only use non-identifying photographs. The selected photo and any selected examples are sent to the hosted Alibaba model via Vercel with zero-data-retention and no-prompt-training routing required. Do not upload client documents, faces, addresses or private records.</p>
 <p className="text-xs font-semibold">Optional approved examples (up to three)</p>
 {(d?.rows??[]).filter(r=>r.split==="train"&&r.room===room).slice(0,12).map(r=><label className="flex items-start gap-2 text-xs" key={r.id}><input type="checkbox" checked={selectedRefs.includes(r.id)} disabled={!selectedRefs.includes(r.id)&&selectedRefs.length>=3} onChange={e=>{setSelectedRefs(old=>e.target.checked?[...old,r.id]:old.filter(x=>x!==r.id));setCloudConsent(false);}}/>{r.label} · {r.propertyGroup}</label>)}
 <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={cloudConsent} onChange={e=>setCloudConsent(e.target.checked)}/>I confirm the target and selected examples are authorised for this hosted provider and contain no identifying data. I accept this single request may use paid credits.</label>
 <Button variant="outline" disabled={busy||!image||!permission||!cloudConsent||!cloud.data?.configured||cloud.data.used>=cloud.data.limit} onClick={()=>void run(async()=>{setCloudConsent(false);setPrediction("");try{const r=await client.guruTraining.cloudSuggest({image,room,framing,deidentified:true,allowMeteredRequest:true,referenceIds:selectedRefs});setPrediction(r.label);setLabel(r.label);}finally{await cloud.refetch();}})}>Ask Guru to suggest an item</Button>
 {prediction&&<p className="text-sm font-semibold">Guru suggested: {prediction}. Correct the item above before saving.</p>}
 </details>
 <Button className="w-full" disabled={busy||!image||!permission||!groupResult.success} onClick={()=>void add()}>Save approved example</Button>
 {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}{notice&&<p role="status" className="rounded-lg bg-brand-50 p-3 text-sm">{notice}</p>}
 </Card>
 <Card className="p-4 space-y-3"><h2 className="font-semibold">Ollama evaluation</h2><p className="text-sm text-ink-700">{d?.tested??0} of {d?.testCount??0} held-out photos evaluated. The local worker compares predictions without and with approved examples. Accuracy reflects only completed tests, not production accuracy. Start the worker on your PC when available. No public Ollama endpoint is needed.</p><p className="text-xs text-ink-500">Model results are stored with the model name. Reset before comparing a new version or changed dataset.</p>
 <Button variant="outline" disabled={busy||!d?.tested} onClick={()=>{if(window.confirm("Clear all evaluation results? Photos and labels will remain."))void run(async()=>{await client.guruTraining.resetTests();await refresh();setNotice("Evaluation results cleared.");});}}>Reset evaluation results</Button>
 <Button variant="outline" disabled={busy} onClick={()=>void run(async()=>{const data=await client.guruTraining.export();const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="guru-training-labels.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);})}>Export labels and results</Button>
 <Button variant="outline" disabled={busy} onClick={()=>void refresh()}>Refresh results</Button></Card>
 <Card className="p-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Approved library</h2><select className="rounded border border-ink-200 p-2 text-sm" value={filter} onChange={e=>{setFilter(e.target.value);setView(null);}}><option value="all">All</option><option value="train">Training</option><option value="test">Held-out tests</option></select></div>
 {q.isPending?<Loading/>:q.error?<ErrorNote error={q.error}/>:!d?.rows.length?<p className="text-sm text-ink-500">No examples yet.</p>:d.rows.filter(r=>filter==="all"||r.split===filter).map(r=><div key={r.id} className="rounded-lg border border-ink-100 p-3 space-y-2"><div className="flex flex-wrap items-center justify-between gap-1"><p className="font-medium text-sm">{r.label} · {r.room}</p><span className="text-xs text-ink-500">{r.split==="train"?"Training":"Held-out test"}</span></div><p className="text-xs text-ink-500">{r.propertyGroup} · {r.framing} · {new Date(r.createdAt).toLocaleDateString("en-GB")}</p>{r.description&&<p className="text-sm">{r.description}</p>}{r.evaluatedAt&&<p className="text-xs">Baseline: {r.baseline} · With examples: {r.assisted} · {r.model}</p>}
 {view?.id===r.id&&<img alt="Approved example" src={"data:image/jpeg;base64,"+view.image} className="max-h-64 w-full object-contain rounded"/>}<div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={()=>void run(async()=>{if(view?.id===r.id)setView(null);else setView({id:r.id,...await client.guruTraining.photo({id:r.id})});})}>{view?.id===r.id?"Hide photo":"View photo"}</Button><Button size="sm" variant="outline" disabled={busy} onClick={()=>{if(window.confirm("Delete this training example and its result permanently?"))void run(async()=>{await client.guruTraining.remove({id:r.id});setView(null);await refresh();});}}>Delete</Button></div></div>)}</Card>
 </div></AppShell>;
}
