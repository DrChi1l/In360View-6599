import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Card} from "./ui/field";
import {Button} from "./ui/button";
import {client} from "../lib/api";

export function GuruPcPilot({owner}:{owner:string}){
 const enabled=useQuery({queryKey:["guru-pc-available",owner],queryFn:()=>client.guruPc.available(),staleTime:30_000});
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[code,setCode]=useState(""),[notice,setNotice]=useState("");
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
  {job&&<Button className="ml-2" disabled={busy} variant="outline" onClick={()=>void run(()=>client.guruPc.cancel({id:job.id}))}>{running?"Cancel test":"Clear result"}</Button>}
 </Card>;
}
