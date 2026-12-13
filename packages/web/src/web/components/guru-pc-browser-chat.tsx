import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Button} from "./ui/button";
import {client} from "../lib/api";

export function GuruPcBrowserChat({owner}:{owner:string}){
 const [asked,setAsked]=useState<{id:string;question:string}|null>(null);
 const [question,setQuestion]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const available=useQuery({queryKey:["guru-pc-browser-chat",owner],queryFn:()=>client.guruPcChat.available(),refetchInterval:15_000});
 const reply=useQuery({
  queryKey:["guru-pc-browser-chat-result",owner,asked?.id],queryFn:()=>client.guruPcChat.result({id:asked!.id}),
  enabled:!!asked,refetchInterval:q=>q.state.data?.state==="queued"||q.state.data?.state==="running"?2500:false,
 });
 if(!available.data?.enabled)return null;
 const state=reply.data?.state,pending=!!asked&&(state===undefined||state==="queued"||state==="running");
 async function run(work:()=>Promise<void>){setBusy(true);setError("");try{await work();}catch(e){setError(e instanceof Error?e.message:"Could not reach your Windows worker.");}finally{setBusy(false);}}
 return <section aria-label="Private Ask Ollama" className="space-y-2 border-t pt-3">
  <h3 className="font-medium">Private Ask Ollama</h3>
  <p className="text-sm">General inventory-app questions only. Don’t include tenant names, addresses or report details. Your paired PC answers using its local Guru model.</p>
  {available.data.paired===false&&<p>Pair your Windows worker above, then refresh this section.</p>}
  {available.data.paired===false&&<Button variant="outline" onClick={()=>void available.refetch()}>Check pairing</Button>}
  {asked&&<p><strong>You:</strong> {asked.question}</p>}
  {pending&&<p role="status">{state==="running"?"Ollama is writing a reply…":"Waiting for the Windows worker…"}</p>}
  {reply.data?.answer&&<p className="whitespace-pre-wrap"><strong>Guru:</strong> {reply.data.answer}</p>}
  {(state==="failed"||state==="expired"||reply.isError)&&<p role="status">No reply. Check the updated worker is running and try again.</p>}
  {error&&<p role="alert">{error}</p>}
  <textarea aria-label="Question for Ollama" className="w-full rounded-lg border border-ink-200 p-3" rows={2} maxLength={500}
    placeholder="How do I finish an offline inspection?" value={question} onChange={e=>setQuestion(e.target.value)}
    disabled={busy||pending||!available.data.paired}/>
  <Button disabled={busy||pending||!available.data.paired||question.trim().length<3} onClick={()=>void run(async()=>{
    const q=question.trim(),r=await client.guruPcChat.ask({question:q,noPersonalDetails:true});setAsked({id:r.id,question:q});setQuestion("");
  })}>Send to my PC</Button>
  {asked&&<Button variant="outline" className="ml-2" disabled={busy} onClick={()=>void run(async()=>{
   await client.guruPcChat.cancel({id:asked.id});setAsked(null);
  })}>{pending?"Cancel question":"Clear reply"}</Button>}
 </section>;
}
