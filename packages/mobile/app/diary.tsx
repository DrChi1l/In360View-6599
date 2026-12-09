import {useState} from "react";
import {Alert,Pressable,Text,View} from "react-native";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Ionicons} from "@expo/vector-icons";
import {client,orpc} from "@/lib/api";
import {Action,Line,Panel,QueryState,Screen,Section,StatusChip,brand,reportType} from "@/components/mobile-ui";
import {Choices,Field,useWork} from "@/components/editor-ui";
import {useColors} from "@/hooks/use-colors";
type Kind="check_in"|"check_out"|"mid_term"|"inventory_only";
type Appointment=Awaited<ReturnType<typeof client.properties.listSchedules>>[number];
const types=["check_in","check_out","mid_term","inventory_only"] as const;
const midTerm=["mid_term"] as const;
const statusLabels:Record<string,string>={new:"Awaiting confirmation",confirmed:"Confirmed",done:"Completed",declined:"Declined"};
function requestTime(b:{status:string;requestedDate:string;requestedTime:string;confirmedDate:string|null;confirmedTime:string|null}){
 const booked=b.status==="confirmed"||b.status==="done";
 return (booked?"Confirmed time: ":"Preferred time: ")+(booked?b.confirmedDate??b.requestedDate:b.requestedDate)+" · "+(booked?b.confirmedTime??b.requestedTime:b.requestedTime);
}
const pad=(n:number)=>String(n).padStart(2,"0");
const dayKey=(d:Date)=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const timeKey=(d:Date)=>pad(d.getHours())+":"+pad(d.getMinutes());
function shift(d:Date,n:number){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
function monday(d:Date){const x=new Date(d);x.setHours(0,0,0,0);return shift(x,-((x.getDay()+6)%7));}
function validDate(date:string,time:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))return null;const d=new Date(date+"T"+time+":00");return Number.isFinite(d.getTime())&&dayKey(d)===date&&timeKey(d)===time?d:null;}
export default function Diary(){
 const router=useRouter(),cache=useQueryClient(),c=useColors(),work=useWork();const params=useLocalSearchParams<{mode?:string;bookingId?:string}>();
 const me=useQuery(orpc.account.me.queryOptions());const admin=me.data?.role==="admin";
 const [mode,M]=useState<"diary"|"bookings"|"tracking">(params.mode==="tracking"?"tracking":params.mode==="bookings"?"bookings":"diary");
 const selfInspection=me.data?.role==="agency"||me.data?.role==="landlord";
 const requests=useQuery({...orpc.portal.requests.queryOptions(),queryKey:["my-inspection-requests",me.data?.id],enabled:!!me.data&&mode==="tracking"});
 const [selected,D]=useState(()=>new Date());const [form,F]=useState(false),[editing,E]=useState<Appointment|null>(null);
 const [propertyId,P]=useState(""),[search,S]=useState(""),[kind,K]=useState<Kind|null>(null),[date,DateSet]=useState(dayKey(new Date())),[time,T]=useState("09:00"),[notes,N]=useState("");
 const week=monday(selected),end=shift(week,7);const range={from:week.getTime(),to:end.getTime()};
 const diary=useQuery({queryKey:["diary",me.data?.id,range.from,range.to],queryFn:()=>client.properties.listSchedules(range),enabled:!!me.data&&mode==="diary"});
 const properties=useQuery({...orpc.properties.list.queryOptions({input:{includeArchived:false,limit:200}}),enabled:mode==="diary"&&form});
 const bookings=useQuery({queryKey:["diary","website-bookings",me.data?.id],queryFn:()=>client.bookings.list({status:"all",limit:200}),enabled:admin&&mode==="bookings"});
 const focus=useQuery({...orpc.bookings.get.queryOptions({input:{id:params.bookingId??""}}),enabled:admin&&mode==="bookings"&&!!params.bookingId});
 const office=useQuery({...orpc.bookings.diary.queryOptions({input:range}),queryKey:["office-diary",me.data?.id,range.from,range.to],enabled:admin&&mode==="diary"});
 const entries=diary.data??[];
 const daily=[
  ...entries.filter(r=>dayKey(new Date(r.scheduledFor))===dayKey(selected)).map(r=>({when:+new Date(r.scheduledFor),kind:"own" as const,row:r})),
  ...(office.data??[]).filter(r=>dayKey(new Date(r.scheduledFor))===dayKey(selected)).map(r=>({when:r.scheduledFor,kind:"service" as const,row:r})),
 ].sort((a,b)=>a.when-b.when);
 const visible=properties.data?.filter(p=>[p.addressLine1,p.postcode,p.city].filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase().trim()))??[];
 const chosen=properties.data?.find(p=>p.id===propertyId);
 const refresh=async()=>{await cache.invalidateQueries();};
 function begin(row?:Appointment){E(row??null);P(row?.propertyId??"");K(row?types.find(v=>v===row.type)??null:selfInspection?"mid_term":null);DateSet(row?dayKey(new Date(row.scheduledFor)):dayKey(selected));T(row?timeKey(new Date(row.scheduledFor)):"09:00");N(row?.notes??"");S("");F(true);}
 const save=()=>work.run(async()=>{const when=validDate(date,time);if(!when||!kind||!propertyId)throw Error("Choose a property, inspection type and valid date/time.");if(notes.length>1000)throw Error("Notes must be 1,000 characters or fewer.");if(editing)await client.properties.reschedule({id:editing.id,type:kind,scheduledFor:when.getTime(),notes:notes.trim()||null});else await client.properties.schedule({propertyId,type:kind,scheduledFor:when.getTime(),notes:notes.trim()||null});D(when);F(false);await refresh();});
 const cancel=(r:Appointment)=>Alert.alert("Cancel appointment?","The appointment will remain in the diary as cancelled. This does not cancel a separate website booking.",[{text:"Keep appointment",style:"cancel"},{text:"Cancel appointment",style:"destructive",onPress:()=>void work.run(async()=>{await client.properties.cancelSchedule({id:r.id});await refresh();})}]);
 return <Screen compact title={mode==="tracking"?"My inspection requests":admin?"Inspection diary":selfInspection?"My mid-term inspections":"My inspection diary"}
 subtitle={mode==="tracking"?"Only requests under your account’s email":admin?"Office appointments and website enquiries":"Your own scheduled work"}
 refreshing={diary.isRefetching||bookings.isRefetching||requests.isRefetching||office.isRefetching}
 onRefresh={()=>void (mode==="tracking"?requests.refetch():mode==="bookings"?bookings.refetch():Promise.all([diary.refetch(),admin?office.refetch():undefined]))}>
 <Action kind="quiet" icon="chevron-back" label={form?"Cancel editing":"Back to account"} onPress={()=>form?F(false):router.back()}/>
 {!form&&admin&&mode!=="tracking"&&<View style={{flexDirection:"row",gap:8}}><View style={{flex:1}}><Action kind={mode==="diary"?"primary":"secondary"} icon="calendar-outline" label="Diary" onPress={()=>M("diary")}/></View><View style={{flex:1}}><Action kind={mode==="bookings"?"primary":"secondary"} icon="mail-outline" label="Enquiries" onPress={()=>M("bookings")}/></View></View>}
 {work.error&&<Line>{work.error}</Line>}
 {form?<Panel><Section title={editing?"Edit appointment":"New appointment"}/>{editing?<Line>{editing.addressLine1}</Line>:<>
 <Field label="Find property" value={search} onChange={S}/><QueryState loading={properties.isPending} error={properties.isError} retry={()=>void properties.refetch()}/>
 {chosen&&<Line>Selected: {chosen.addressLine1}</Line>}
 {visible.filter(p=>!chosen||p.id!==chosen.id).slice(0,12).map(p=><Pressable key={p.id} accessibilityRole="button" onPress={()=>P(p.id)} style={{minHeight:44,borderBottomWidth:1,borderBottomColor:c.border,justifyContent:"center"}}><Line>{p.addressLine1}</Line><Line muted>{p.postcode}</Line></Pressable>)}
 {!visible.length&&<Line muted>No matching property.</Line>}</>}
 <Section title="Inspection type"/><Choices values={selfInspection?midTerm:types} value={kind} onChange={K}/>
 <Field label="Date (YYYY-MM-DD)" value={date} onChange={DateSet}/><Field label="Time (HH:MM, 24 hour)" value={time} onChange={T}/><Line muted>Time is entered in this device's local time zone.</Line>
 <Field label="Access / appointment notes" value={notes} onChange={N} multiline/>
 <Action label={work.busy?"Saving…":"Save appointment"} icon="checkmark" disabled={work.busy||!propertyId||!kind||!validDate(date,time)||notes.length>1000} onPress={save}/></Panel>:mode==="tracking"?<>
 <QueryState loading={requests.isPending} error={requests.isError} retry={()=>void requests.refetch()}/>
 {requests.isSuccess&&!requests.data.length&&<Panel><Line muted>No requests under your account’s email yet.</Line></Panel>}
 {requests.data?.map(b=><Panel key={b.id}><Section title={b.propertyAddress} detail={statusLabels[b.status]??b.status}/><Line muted>{b.inspectionType??"Inspection"} · {b.reference}</Line><Line>{requestTime(b)}</Line>{b.status==="new"&&<Line muted>No appointment has been booked yet.</Line>}</Panel>)}
 </>:mode==="bookings"?<>
 {!admin?<Line muted>Website bookings are available to administrators only.</Line>:<>
 <QueryState loading={bookings.isPending} error={bookings.isError} retry={()=>void bookings.refetch()}/>
 {params.bookingId&&<QueryState loading={focus.isPending} error={focus.isError} retry={()=>void focus.refetch()}/>}
 {focus.data&&<Panel><Section title="Selected booking"/><Line>{focus.data.propertyAddress}</Line><Line muted>{focus.data.inspectionType??"Inspection"} · {focus.data.reference}</Line><StatusChip status={focus.data.status}/><Line>{requestTime(focus.data)}</Line><Line muted>{focus.data.contactName}</Line></Panel>}
 <Line muted>New website enquiries don’t reserve a time. Confirm or reschedule visits in the website admin diary.</Line>
 {bookings.data?.bookings.filter(b=>b.status==="new"&&b.id!==focus.data?.id).sort((a,b)=>(a.confirmedDate??a.requestedDate).localeCompare(b.confirmedDate??b.requestedDate)||(a.confirmedTime??a.requestedTime).localeCompare(b.confirmedTime??b.requestedTime)).map(b=><Panel key={b.id}><View style={{flexDirection:"row",justifyContent:"space-between",gap:8}}><View style={{flex:1}}><Line>{b.propertyAddress}</Line><Line muted>{b.inspectionType??"Inspection"} · {b.reference}</Line></View><StatusChip status={b.status}/></View><Line>{requestTime(b)}</Line><Line muted>{b.contactName}</Line>{!!b.accessNotes&&<Line muted>{b.accessNotes}</Line>}</Panel>)}
 {bookings.isSuccess&&!bookings.data?.bookings.some(b=>b.status==="new")&&<Line muted>No new website enquiries.</Line>}
 </>}</>:<>
 <Panel><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
 <Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={()=>D(shift(selected,-7))} style={{width:44,height:44,alignItems:"center",justifyContent:"center"}}><Ionicons name="chevron-back" size={20} color={c.primary}/></Pressable>
 <Text style={{fontSize:15,fontWeight:"700",color:c.foreground}}>{week.toLocaleDateString("en-GB",{day:"numeric",month:"short"})} – {shift(week,6).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}</Text>
 <Pressable accessibilityRole="button" accessibilityLabel="Next week" onPress={()=>D(shift(selected,7))} style={{width:44,height:44,alignItems:"center",justifyContent:"center"}}><Ionicons name="chevron-forward" size={20} color={c.primary}/></Pressable></View>
 <View style={{flexDirection:"row",gap:3}}>{Array.from({length:7},(_,i)=>shift(week,i)).map(d=>{const active=dayKey(d)===dayKey(selected);const count=entries.filter(r=>dayKey(new Date(r.scheduledFor))===dayKey(d)&&r.status==="scheduled").length+(office.data??[]).filter(r=>r.status==="confirmed"&&dayKey(new Date(r.scheduledFor))===dayKey(d)).length;return <Pressable key={dayKey(d)} accessibilityRole="button" accessibilityState={{selected:active}} accessibilityLabel={d.toDateString()+", "+count+" appointments"} onPress={()=>D(d)} style={{flex:1,minHeight:55,alignItems:"center",justifyContent:"center",backgroundColor:active?brand:c.background,borderRadius:3,gap:3}}><Text style={{fontSize:10,color:active?"white":c.mutedForeground}}>{d.toLocaleDateString("en-GB",{weekday:"short"})}</Text><Text style={{fontSize:15,fontWeight:"700",color:active?"white":c.foreground}}>{d.getDate()}</Text><Text style={{fontSize:10,color:active?"white":c.mutedForeground}}>{count?count+" jobs":"–"}</Text></Pressable>})}</View>
 <Action kind="quiet" label="Today" icon="today-outline" onPress={()=>D(new Date())}/></Panel>
 <Action kind="primary" icon="add" label="New appointment" onPress={()=>begin()}/>
 <Section title={selected.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"})} detail={daily.length+" appointments"}/>
 <QueryState loading={diary.isPending||(admin&&office.isPending)} error={diary.isError||(admin&&office.isError)} retry={()=>void Promise.all([diary.refetch(),admin?office.refetch():undefined])}/>
 {diary.isSuccess&&(!admin||office.isSuccess)&&!daily.length&&<Panel><Line muted>No appointments scheduled for this day.</Line></Panel>}
 {daily.map(item=>item.kind==="service"?<Panel key={item.row.id}>
 <Section title={timeKey(new Date(item.when))+" · "+item.row.address} detail={statusLabels[item.row.status]??item.row.status}/>
 <Line muted>{item.row.inspectionType??"Inspection"} · Website booking · {item.row.reference}</Line>
 <Action kind="quiet" label="View booking" onPress={()=>router.push({pathname:"/diary",params:{mode:"bookings",bookingId:item.row.id}})}/>
 </Panel>:((r:Appointment)=><Panel key={r.id}><View style={{flexDirection:"row",alignItems:"center",gap:10}}><View style={{width:53}}><Text style={{fontSize:16,fontWeight:"700",color:c.primary}}>{timeKey(new Date(r.scheduledFor))}</Text></View><View style={{flex:1}}><Line>{r.addressLine1}</Line><Line muted>{reportType(r.type)} · {r.postcode}</Line></View><StatusChip status={r.status}/></View>{!!r.notes&&<Line muted>{r.notes}</Line>}<Action kind="quiet" icon="home-outline" label="Open property" onPress={()=>router.push({pathname:"/property",params:{id:r.propertyId}})}/>{!!r.reportId&&<Action kind="quiet" label="Open report" icon="document-outline" onPress={()=>router.push({pathname:"/inspection",params:{id:r.reportId!}})}/>}
 {r.status==="scheduled"&&<View style={{flexDirection:"row",gap:8}}><View style={{flex:1}}><Action kind="secondary" label="Edit" icon="create-outline" disabled={work.busy} onPress={()=>begin(r)}/></View><View style={{flex:1}}><Action kind="danger" label="Cancel" disabled={work.busy} onPress={()=>cancel(r)}/></View></View>}</Panel>)(item.row))}
 </>}
 </Screen>;
}
