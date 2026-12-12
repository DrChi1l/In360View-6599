import {useState} from "react";
import {Image,Text,View,Pressable,Alert,Linking} from "react-native";
import {FocusInput} from "@/components/keyboard-scroll";
import {File} from "expo-file-system";
import {useSession} from "@/lib/session";
import {useWork} from "@/components/editor-ui";
import {useLocalSearchParams,useRouter} from "expo-router";
import {Ionicons} from "@expo/vector-icons";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {client,orpc} from "@/lib/api";
import {guruVisionAvailable,referenceStatus,importReferencePack,clearReferences} from "@/lib/guru-vision";
import {useColors} from "@/hooks/use-colors";
import {Action,Line,NavRow,Panel,QueryState,Screen,Section,reportType,brand} from "@/components/mobile-ui";
import {guruReply} from "../../../web/src/web/lib/guru-conversation";
import {reviewGuruReport,compareGuruRatings} from "../../../web/src/web/lib/guru";
import {checklistRoomType} from "../../../web/src/api/lib/mid-term";

type Mode="sort"|"write"|"review"|"compare"|"chat";
const tools:{id:Mode;title:string;detail:string;icon:keyof typeof Ionicons.glyphMap}[]=[
 {id:"sort",title:"Smart Photo Sorting",detail:"Sort photos across a report or within one room",icon:"images-outline"},
 {id:"write",title:"Smart Report Writing",detail:"Generate notes from verified observations",icon:"create-outline"},
 {id:"review",title:"Report Review",detail:"Check missing assessments and evidence",icon:"clipboard-outline"},
 {id:"compare",title:"Compare Inspections",detail:"Compare recorded check-in and check-out ratings",icon:"swap-horizontal-outline"},
 {id:"chat",title:"Ask Guru",detail:"Guided help for your inventory workflow",icon:"chatbubbles-outline"}
];
function reply(question:string){
 const q=question.toLowerCase();
 if(/fair wear|liabilit|deposit deduction|tenant dispute/.test(q))return "Compare the original check-in evidence with the check-out evidence. Record visible differences and keep tenant comments separate from clerk observations. Guru cannot decide responsibility, fair wear and tear, or deductions.";
 if(/meter|key handover|alarm|working order|safety test/.test(q))return "Record meters, keys and alarms in their dedicated report sections. A photograph can show a visible item or reading; it cannot prove an alarm test, electrical safety, a key working, or an appliance functioning. Record only checks actually performed and mark inaccessible items as such.";
 if(/professional clean|cleanliness|condition rating/.test(q))return "Condition records physical wear and damage; cleanliness records dirt, dust, residue and cleaning needs. Assess separately. Do not infer professional cleaning, smell or functionality from an image; retain evidence and note the limits of the inspection.";
 if(/room overview|wide angle|close up|close-up/.test(q))return "Use room overview photographs for the general layout and separate close-ups for the intended fixture or fitting. A picture containing several objects may require manual assignment. Confirm the intended subject before saving.";
 if(/photo|picture|camera|sort|upload/.test(q))return "Open Smart Photo Sorting, select an editable report, then choose mixed rooms or a single room. Confirm each suggested destination before uploading. Uncertain photos can be assigned manually or kept as room evidence.";
 if(/delet|swipe|remove item/.test(q))return "Open an unsigned report and select a room. Swipe an item left or tap its red bin, then confirm deletion. This also removes its attached photos.";
 if(/smart fill|writing|description|notes|wording/.test(q))return "Select Smart Report Writing, then a report, room and item. Use Guru Smart Fill after entering ratings and verified observations. Review the generated note and save it.";
 if(/compare|difference|damage|condition analysis/.test(q))return "Compare Inspections checks saved ratings against the linked previous report. Guru does not determine damage, liability, or cleanliness from photos. Verify every observation yourself.";
 if(/report review|missing|quality|complete report/.test(q))return "Select Report Review and choose a report. Guru flags missing assessments, notes and evidence. These are advisory checks, not certification or compliance decisions.";
 return guruReply(question,"en").text;
}
export default function Guru(){
 const router=useRouter(),c=useColors();const scope=useSession()?.userId;const work=useWork();const cache=useQueryClient();
 const profile=useQuery({queryKey:["guru-profile",scope],queryFn:()=>client.account.me(),enabled:!!scope});
 const library=useQuery({queryKey:["guru-reference-library",scope],queryFn:()=>referenceStatus(scope!),enabled:!!scope&&guruVisionAvailable,staleTime:0});
 const refreshLibrary=()=>void cache.invalidateQueries({queryKey:["guru-reference-library",scope]});
 const importLibrary=()=>void work.run(async()=>{if(!scope)throw Error("Sign in first.");const selection=await File.pickFileAsync(undefined,"application/json");const file=Array.isArray(selection)?selection[0]:selection;if(!file)return;await importReferencePack(file.uri,scope);refreshLibrary();});
 const eraseLibrary=()=>Alert.alert("Remove private visual library?","This deletes locally stored visual features and learned examples. Reports and original photographs are unchanged.",[{text:"Cancel",style:"cancel"},{text:"Remove",style:"destructive",onPress:()=>void work.run(async()=>{if(scope)await clearReferences(scope);refreshLibrary();})}]);const params=useLocalSearchParams<{reportId?:string}>();
 const [mode,setMode]=useState<Mode|null>(null);const [reportId,setReport]=useState<string|null>(typeof params.reportId==="string"?params.reportId:null);const [roomId,setRoom]=useState<string|null>(null);
 const [question,Q]=useState("");const [turns,T]=useState<{question:string;answer:string}[]>([]);
 const list=useQuery({...orpc.reports.list.queryOptions({input:{limit:100,mobileWorkspace:true}}),enabled:!!mode&&mode!=="chat"});
 const detail=useQuery({queryKey:["guru-hub-report",reportId],queryFn:()=>client.reports.get({id:reportId!}),enabled:!!reportId&&!!mode&&mode!=="chat",staleTime:0});
 const d=detail.data,room=d?.rooms.find(r=>r.id===roomId),editable=!d?.report.lockedAt;
 const active=tools.find(t=>t.id===mode);const rows=list.data?.filter(r=>mode==="compare"?r.type==="check_out":mode==="sort"||mode==="write"?!r.lockedAt:true)??[];
 const send=(value:string)=>{const clean=value.trim();if(!clean)return;T(old=>[...old,{question:clean,answer:reply(clean)}].slice(-30));Q("");};
 const chooseMode=(m:Mode)=>{setMode(m);setRoom(null);if(m==="compare"||m==="write"||m==="sort")setReport(null);};
 return <Screen title="Guru" subtitle="Your intelligent inventory assistant">
  <View style={{backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:3,padding:16,flexDirection:"row",alignItems:"center",gap:12}}>
   <Image source={require("../../../web/public/images/guru-avatar.webp")} accessibilityLabel="Guru" style={{width:64,height:64,borderRadius:32,backgroundColor:"#FFFFFF"}} resizeMode="cover"/>
   <View style={{flex:1,gap:5}}><Text style={{color:"white",fontSize:21,fontWeight:"700"}}>Guru assistant</Text><Text style={{color:c.mutedForeground,fontSize:13,lineHeight:18}}>Less admin. More accurate evidence. You stay in control.</Text></View>
  </View>
  {!mode?<><Section title="How can Guru help?"/>{profile.data?.role==="admin"&&<NavRow title="Guru Training Centre" detail="Open your private cloud library and approve examples" icon="school-outline" onPress={()=>void Linking.openURL("https://www.in360view.co.uk/guru-training")}/>}{tools.map(t=><NavRow key={t.id} title={t.title} detail={t.detail} icon={t.icon} onPress={()=>chooseMode(t.id)}/>)}{guruVisionAvailable&&<Panel><Section title="Private visual reference library" detail="Learn from labelled inventory photographs on this device."/><Line muted>Import a Guru reference JSON file using the device file picker. The app computes visual features locally and evaluates the separate validation property before enabling visual auto-suggestions. Import replaces the existing library and learned examples.</Line>{library.data&&<><Line>{library.data.references} reference photos · {library.data.categories} categories · {library.data.learned} learned examples</Line>{library.data.validation>0&&<><Line>Separate-property benchmark: {library.data.correct}/{library.data.validation} first choices correct.</Line><Line muted>Strong matches: {library.data.acceptedCorrect}/{library.data.accepted} correct; {library.data.autoEligible?"visual auto-suggestions enabled":"visual candidates require review"}. This benchmark is not a guarantee for new properties.</Line></>}</>}{library.isError&&<Line muted>Reference library could not be read. Reimport or remove it.</Line>}{work.error&&<Line>{work.error}</Line>}<Action icon="download-outline" label={work.busy?"Preparing visual references…":"Import Guru reference library"} disabled={work.busy||!scope} onPress={()=>Alert.alert("Import private reference library?","This replaces the previous library. Only import photographs you are authorised to use. Original images are processed locally; only visual features are retained.",[{text:"Cancel",style:"cancel"},{text:"Import",onPress:importLibrary}])}/>{(library.data?.references||library.data?.learned||library.isError)?<Action kind="danger" label="Remove reference library" disabled={work.busy} onPress={eraseLibrary}/>:null}</Panel>}<Panel><Line muted>{guruVisionAvailable?"On-device photo recognition is available.":"Photo recognition is unavailable on this device; manual sorting is available."} Guru uses guided tools and does not make legal, safety or condition judgments.</Line></Panel></>:<>
   <Action kind="quiet" icon="chevron-back" label="All Guru tools" onPress={()=>{setMode(null);setRoom(null);}}/>
   <Section title={active?.title??"Guru"} detail={active?.detail}/>
   {mode==="chat"?<><Panel><Line>Ask me how to use In360View. I offer guided answers, not unrestricted AI chat. Please do not enter tenant details.</Line>{["How do I sort photos?","How do I delete an item?","How does Smart Fill work?","How do I review a report?"].map(q=><Action key={q} kind="secondary" label={q} onPress={()=>send(q)}/>)}</Panel>{turns.map((t,n)=><Panel key={n}><Text style={{color:c.primary,fontWeight:"700"}}>{t.question}</Text><Line>{t.answer}</Line></Panel>)}<Panel><FocusInput accessibilityLabel="Ask Guru" value={question} onChangeText={Q} maxLength={500} placeholder="Ask Guru a question…" placeholderTextColor={c.mutedForeground} style={{minHeight:48,color:c.foreground,borderColor:c.border,borderWidth:1,padding:10,borderRadius:4}} onSubmitEditing={()=>send(question)}/><Action icon="send-outline" label="Send" disabled={!question.trim()} onPress={()=>send(question)}/></Panel></>:<>
    {!reportId?<><Section title="Choose a report"/><QueryState loading={list.isPending} error={list.isError} retry={()=>void list.refetch()}/>{rows.map(r=><NavRow key={r.id} title={r.property.addressLine1} detail={reportType(r.type)+" · "+(r.reference??r.status)} icon="document-text-outline" onPress={()=>{setReport(r.id);setRoom(null);}}/>)}{list.isSuccess&&!rows.length&&<Line muted>No eligible reports are available.</Line>}</>:<>
     <Action kind="secondary" label="Choose another report" onPress={()=>{setReport(null);setRoom(null);}}/>
     <QueryState loading={detail.isPending} error={detail.isError} retry={()=>void detail.refetch()}/>
     {d&&<><Panel><Line>{d.property.addressLine1}</Line><Line muted>{reportType(d.report.type)} · {d.report.reference??d.report.status}</Line></Panel>
      {(mode==="sort"||mode==="write")&&(!editable?<Line>This report is signed and read only. Choose another report.</Line>:<>
       {mode==="sort"&&d.rooms.length>0&&<Action icon="images-outline" label="Sort photos from mixed rooms" onPress={()=>router.push({pathname:"/capture",params:{reportId:d.report.id,source:"review",guru:"1"}})}/>}
       {(!room||mode==="sort")&&<><Section title="Choose a room"/>{d.rooms.map(r=><NavRow key={r.id} title={r.name} detail={r.items.length+" items · "+r.photoCount+" photos"} icon="home-outline" onPress={()=>mode==="sort"?router.push({pathname:"/capture",params:{reportId:d.report.id,roomId:r.id,guru:"1"}}):setRoom(r.id)}/>)}{!d.rooms.length&&<Line muted>Add rooms to this report before using Guru.</Line>}</>}
       {mode==="write"&&room&&<><Action kind="secondary" label="Choose another room" onPress={()=>setRoom(null)}/><Section title={room.name}/>{room.roomType===checklistRoomType?<><Line>Mid-term checklist observations are entered in the section editor.</Line><Action label="Open checklist section" onPress={()=>router.push({pathname:"/inspection",params:{id:d.report.id,roomId:room.id}})}/></>:room.items.map(i=><NavRow key={i.id} title={i.name} detail="Open item and use Guru Smart Fill" icon="create-outline" onPress={()=>router.push({pathname:"/inspection",params:{id:d.report.id,roomId:room.id,itemId:i.id}})}/>)}</>}
      </>)}
      {mode==="review"&&<><Section title="Saved report checks"/>{d.rooms.some(r=>r.roomType===checklistRoomType)?<>{d.rooms.filter(r=>!r.completed).map(r=><NavRow key={r.id} title={r.name} detail="Section not marked complete" icon="alert-circle-outline" onPress={()=>router.push({pathname:"/inspection",params:{id:d.report.id,roomId:r.id}})}/>)}<Line muted>{d.photos.length} saved evidence photos. Review checklist answers manually.</Line></>:<>{reviewGuruReport({rooms:d.rooms,photos:d.photos,reportType:d.report.type}).map((f,n)=><Panel key={n}><Line>{f.label} ({f.count})</Line>{f.roomId&&<Action kind="quiet" label={d.rooms.find(r=>r.id===f.roomId)?.name??"Open room"} onPress={()=>router.push({pathname:"/inspection",params:{id:d.report.id,roomId:f.roomId!}})}/>}</Panel>)}{!reviewGuruReport({rooms:d.rooms,photos:d.photos,reportType:d.report.type}).length&&<Line>No issues found by these checks. Manual review is still required.</Line>}</>}<Line muted>Advisory checks of saved information only. This is not a compliance assessment.</Line><Action kind="secondary" label="Open report" onPress={()=>router.push({pathname:"/inspection",params:{id:d.report.id}})}/></>}
      {mode==="compare"&&<><Section title="Recorded rating differences"/>{!d.report.baseReportId?<Line>No linked previous report is available.</Line>:<>{d.rooms.flatMap(r=>r.items.flatMap(i=>{const previous=i.previousItemId?d.previousItems[i.previousItemId]:undefined;const differences=previous?compareGuruRatings(previous,i):[];return differences.length?[<Panel key={i.id}><Line>{r.name} · {i.name}</Line>{differences.map(v=><Line key={v.label}>{v.label}: {v.before} → {v.after}</Line>)}<Action kind="quiet" label="Open item" onPress={()=>router.push({pathname:"/inspection",params:{id:d.report.id,roomId:r.id,itemId:i.id}})}/></Panel>]:[];}))}{!d.rooms.some(r=>r.items.some(i=>i.previousItemId&&d.previousItems[i.previousItemId]&&compareGuruRatings(d.previousItems[i.previousItemId],i).length>0))&&<Line>No recorded rating differences found. Missing ratings are not compared.</Line>}<Line muted>These are differences in saved ratings, not a finding of damage or liability.</Line></>}</>}
     </>}
    </>}
   </>}
  </>}
 </Screen>;
}
