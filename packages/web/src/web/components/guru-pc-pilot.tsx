import {GURU_ROOMS} from "../../api/lib/guru-training";
import {GuruPcBrowserChat} from "./guru-pc-browser-chat";
import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Card} from "./ui/field";
import {Button} from "./ui/button";
import {client} from "../lib/api";

async function prepareStagedFile(file:File){
 if(file.size>12_000_000||!/\.(jpe?g|png|webp)$/i.test(file.name))throw Error("Use a staged JPEG, PNG or WebP under 12 MB.");
 const url=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=url;await image.decode();
  const r=Math.min(1,900/Math.max(image.width,image.height));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*r));canvas.height=Math.max(1,Math.round(image.height*r));
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Could not prepare this photo.");
  ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const jpeg=canvas.toDataURL("image/jpeg",0.78).split(",")[1];
  if(!jpeg||jpeg.length>500_000)throw Error("Try a smaller staged photo.");
  return jpeg;
 }finally{URL.revokeObjectURL(url);}
}
export function GuruPcPilot({owner}:{owner:string}){
 const enabled=useQuery({queryKey:["guru-pc-available",owner],queryFn:()=>client.guruPc.available(),staleTime:30_000});
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[code,setCode]=useState(""),[notice,setNotice]=useState("");
 const [room,setRoom]=useState<typeof GURU_ROOMS[number]>("Kitchen"),[sample,setSample]=useState(""),[consent,setConsent]=useState(false);
 const active=useQuery({
  queryKey:["guru-pc-pilot",owner],queryFn:()=>client.guruPc.current(),enabled:enabled.data?.enabled===true,
  refetchInterval:q=>{
   const state=q.state.data?.job?.state;
   return state==="queued"||state==="running"?2500:false;
  },
 });
 if(!enabled.data?.enabled)return null;
 const job=active.data?.job;
 const running=job?.state==="queued"||job?.state==="running";
 const run=async(fn:()=>Promise<unknown>)=>{
  setBusy(true);setError("");setNotice("");
  try{await fn();await active.refetch();}
  catch(e){setError(e instanceof Error?e.message:"The private test could not run.");}
  finally{setBusy(false);}
 };
 return <Card className="p-4 space-y-3">
  <h2 className="font-semibold">Private Ollama PC test</h2>
  <p className="text-sm">Send a built-in sample to your Windows worker. It runs your local Guru model and returns only an item suggestion. No inspection photos, tenant details or report changes.</p>
  <div className="flex flex-wrap items-center gap-2">
   <Button disabled={busy||running} variant="outline" onClick={()=>void run(async()=>{setCode((await client.guruPc.pair()).code);setNotice("Pairing code created. Copy it into the Windows worker, not into chat.");})}>Create Windows pairing code</Button>
   {code&&<Button variant="outline" onClick={()=>void navigator.clipboard.writeText(code).then(()=>{setNotice("Code copied. Paste it into the Windows worker window.");setCode("");}).catch(()=>setError("Could not copy. Open this page on your Windows PC."))}>Copy pairing code</Button>}
   {active.data?.paired&&<Button disabled={busy} variant="outline" onClick={()=>void run(async()=>{await client.guruPc.disconnect();setCode("");setNotice("PC disconnected.");})}>Disconnect PC</Button>}
  </div>
  {notice&&<p role="status">{notice}</p>}
  {job?.state==="queued"&&<p>Waiting for the PC. Make sure the worker and Ollama are running.</p>}
  {job?.state==="running"&&<p>The PC picked up the test.</p>}
  {job?.state==="failed"&&<p>The PC could not return a suggestion. Check the worker window.</p>}
  {job?.state==="complete"&&<p>Suggestion: <strong>{job.suggestion}</strong>. This is a connection test, not an accuracy score.</p>}
  {error&&<p role="alert">{error}</p>}
  <Button disabled={busy||running||!active.data?.paired} onClick={()=>void run(()=>client.guruPc.start())}>Run built-in photo test</Button>
  {enabled.data.staged&&<div className="space-y-2 border-t pt-3">
   <p className="font-medium">Optional staged photo</p>
   <p className="text-sm">Choose a practice photo you took for this test. No tenant photos, people, addresses or documents. The image goes only to your paired Windows worker via a short-lived encrypted queue, not to an inspection report.</p>
   <label className="block">Room <select value={room} onChange={e=>setRoom(e.target.value as typeof room)} disabled={busy||running}>{GURU_ROOMS.map(r=><option key={r}>{r}</option>)}</select></label>
   <input type="file" aria-label="Choose staged photo" accept="image/jpeg,image/png,image/webp" disabled={busy||running} onChange={e=>{
    const f=e.target.files?.[0];e.target.value="";setSample("");setConsent(false);
    if(f)void run(async()=>{setSample(await prepareStagedFile(f));});
   }}/>
   {sample&&<img src={"data:image/jpeg;base64,"+sample} className="max-h-40 object-contain" alt="Selected staged preview"/>}
   <label className="block text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy||running}/> This is a staged practice photo with no identifying content.</label>
   <Button disabled={busy||running||!sample||!consent||!active.data?.paired} onClick={()=>void run(async()=>{
    await client.guruPc.stage({room,image:sample,stagedOnly:true});setSample("");setConsent(false);
   })}>Ask Ollama for an item suggestion</Button>
  </div>}
  {job&&<Button className="ml-2" disabled={busy} variant="outline" onClick={()=>void run(()=>client.guruPc.cancel({id:job.id}))}>{running?"Cancel test":"Clear result"}</Button>}
  <GuruPcBrowserChat key={owner} owner={owner}/>
 </Card>;
}
