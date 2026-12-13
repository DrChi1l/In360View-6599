import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {useNetworkState} from "expo-network";
import {Action,Line,Panel,Section} from "@/components/mobile-ui";
import {FocusInput} from "@/components/keyboard-scroll";
import {useColors} from "@/hooks/use-colors";
import {client} from "@/lib/api";

export function GuruPcChatPanel({owner}:{owner:string}){
 const c=useColors(),net=useNetworkState(),offline=net.isConnected===false||net.isInternetReachable===false;
 const [asked,setAsked]=useState<{id:string;question:string}|null>(null);
 const [question,setQuestion]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const available=useQuery({queryKey:["guru-pc-chat-available",owner],queryFn:()=>client.guruPcChat.available(),enabled:!offline,staleTime:10_000});
 const latest=useQuery({
  queryKey:["guru-pc-chat-result",owner,asked?.id],queryFn:()=>client.guruPcChat.result({id:asked!.id}),
  enabled:!!asked&&!offline,refetchInterval:q=>q.state.data?.state==="queued"||q.state.data?.state==="running"?2500:false,
 });
 if(!available.data?.enabled)return null;
 const state=latest.data?.state,running=!!asked&&(state===undefined||state==="queued"||state==="running");
 const paired=available.data.paired;
 async function send(){
  const clean=question.trim();if(clean.length<3||busy||offline||!paired||running)return;
  setBusy(true);setError("");
  try{const r=await client.guruPcChat.ask({question:clean,noPersonalDetails:true});setAsked({id:r.id,question:clean});setQuestion("");}
  catch(e){setError(e instanceof Error?e.message:"Could not send to the PC. Quick help is still available below.");}
  finally{setBusy(false);}
 }
 return <Panel>
  <Section title="Ask Ollama" detail="Private pilot. Replies come from your paired Windows PC."/>
  <Line muted>Ask about the app or a fictional example. Don’t enter names, addresses or tenant details. No report is opened.</Line>
  {(offline||!paired)&&<Line>{offline?"Offline. Use quick help below.":"Pair your PC in Guru Training Centre, then reopen Ask Guru."}</Line>}
  {!!asked&&<Line>{asked.question}</Line>}
  {running&&<Line muted>{state==="running"?"Ollama is writing a reply…":"Waiting for the Windows worker…"}</Line>}
  {latest.data?.answer&&<Line>{latest.data.answer}</Line>}
  {(state==="expired"||state==="failed"||latest.isError)&&<Line>The PC reply isn’t available. Try again or use quick help.</Line>}
  {error&&<Line>{error}</Line>}
  <FocusInput accessibilityLabel="Question for Ollama" value={question} maxLength={500} multiline editable={!running&&!busy&&!offline&&paired}
    onChangeText={setQuestion} placeholder="How do I finish an offline report?" style={{minHeight:65,padding:10,borderWidth:1,borderColor:c.border,color:c.foreground,borderRadius:5}}/>
  <Action label={busy?"Sending…":"Send to my PC"} disabled={busy||running||offline||!paired||question.trim().length<3} onPress={()=>void send()}/>
  {asked&&<Action kind="quiet" label={running?"Cancel question":"Clear reply"} disabled={busy||offline} onPress={()=>void client.guruPcChat.cancel({id:asked.id}).then(()=>setAsked(null)).catch(()=>setError("Could not cancel. The question expires after five minutes."))}/>}
 </Panel>;
}
