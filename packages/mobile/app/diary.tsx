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
type Booking=Awaited<ReturnType<typeof client.bookings.get>>;
type Appointment=Awaited<ReturnType<typeof client.properties.listSchedules>>[number];
const types=["check_in","check_out","mid_term","inventory_only"] as const;
const pad=(n:number)=>String(n).padStart(2,"0");
const dayKey=(d:Date)=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const timeKey=(d:Date)=>pad(d.getHours())+":"+pad(d.getMinutes());
function shift(d:Date,n:number){const x=new Date(d);x.setDate(x.getDate()+n);return x;}
function monday(d:Date){const x=new Date(d);x.setHours(0,0,0,0);return shift(x,-((x.getDay()+6)%7));}
function validDate(date:string,time:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))return null;const d=new Date(date+"T"+time+":00");return Number.isFinite(d.getTime())&&dayKey(d)===date&&timeKey(d)===time?d:null;}
function BookingCard({booking:b,focused=false,onChange}:{booking:Booking;focused?:boolean;onChange:()=>Promise<unknown>}){
 const work=useWork();
 const [alternative,setAlternative]=useState(false);
 const [date,setDate]=useState(b.requestedDate);
 const [time,setTime]=useState(b.requestedTime.padStart(5,"0"));
 const [notice,setNotice]=useState("");
 const [confirmed,setConfirmed]=useState<Booking|null>(null);
 const current=confirmed&&b.status==="new"?confirmed:b;
 const zone=b.propertyCountry==="ES"?"mainland Spain time":"UK time";
 const requestedTime=b.requestedTime.padStart(5,"0");
 const validSlot=(d:string,t:string)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))return false;
  const parsed=new Date(d+"T00:00:00Z");
  return Number.isFinite(+parsed)&&parsed.toISOString().slice(0,10)===d;
 };
 const submit=(d:string,t:string)=>{
  Alert.alert("Confirm inspection?",`${d} at ${t} (${zone}). This reserves the slot and sends a confirmation email to the requester.`,[
   {text:"Cancel",style:"cancel"},{text:"Confirm and email",onPress:()=>void work.run(async()=>{
    setNotice("");
    const saved=await client.bookings.update({id:b.id,status:"confirmed",expectedStatus:"new",confirmedDate:d,confirmedTime:t,notifyCustomer:true});
    setConfirmed(saved);
    setAlternative(false);
    setNotice(saved.emailed?"Inspection confirmed. Confirmation email sent.":"Inspection confirmed, but the email did not send. You can retry below.");
    await onChange();
   })}
  ]);
 };
 const resend=()=>void work.run(async()=>{
  setNotice("");
  const saved=await client.bookings.resendConfirmation({id:b.id});
  setConfirmed(saved);
  setNotice(saved.emailed?"Confirmation email sent.":"The email did not send. Try again or contact the requester directly.");
  await onChange();
 });
 return <Panel>
  {focused&&<Section title="Selected booking"/>}
  <View style={{flexDirection:"row",justifyContent:"space-between",gap:8}}>
   <View style={{flex:1}}><Line>{b.propertyAddress}</Line><Line muted>{b.inspectionType??"Inspection"} · {b.reference}</Line></View>
   <StatusChip status={current.status}/>
  </View>
  <Line>{current.status==="new"?"Requested: ":""}{current.confirmedDate??b.requestedDate} · {current.confirmedTime??requestedTime} ({zone})</Line>
  <Line muted>{b.contactName}</Line>{!!b.accessNotes&&<Line muted>{b.accessNotes}</Line>}
  {!!work.error&&<Line>{work.error}</Line>}
  {!!notice&&<Line>{notice}</Line>}
  {current.status==="new"&&(!alternative?<View style={{gap:8}}>
   <Action icon="checkmark" label="Confirm requested time" disabled={work.busy||!validSlot(b.requestedDate,requestedTime)} onPress={()=>submit(b.requestedDate,requestedTime)}/>
   <Action kind="secondary" icon="calendar-outline" label="Choose another date or time" disabled={work.busy} onPress={()=>setAlternative(true)}/>
  </View>:<View style={{gap:8}}>
   <Field label="Date (YYYY-MM-DD)" value={date} onChange={setDate}/>
   <Field label="Time (HH:MM, 24 hour)" value={time} onChange={setTime}/>
   <Line muted>Enter the property's local date and time ({zone}).</Line>
   <Action icon="checkmark" label="Review and confirm this time" disabled={work.busy||!validSlot(date.trim(),time.trim())} onPress={()=>submit(date.trim(),time.trim())}/>
   <Action kind="quiet" label="Cancel change" disabled={work.busy} onPress={()=>setAlternative(false)}/>
  </View>)}
  {current.status==="confirmed"&&!current.confirmationSentAt&&<Action kind="secondary" label="Retry confirmation email" icon="mail-outline" disabled={work.busy} onPress={resend}/>}
 </Panel>;
}
export default function Diary(){
 const router=useRouter(),cache=useQueryClient(),c=useColors(),work=useWork();const params=useLocalSearchParams<{mode?:string;bookingId?:string}>();
 const me=useQuery(orpc.account.me.queryOptions());const admin=me.data?.role==="admin";
 const [mode,M]=useState<"diary"|"bookings">(params.mode==="bookings"?"bookings":"diary");
 const [selected,D]=useState(()=>new Date());const [form,F]=useState(false),[editing,E]=useState<Appointment|null>(null);
 const [propertyId,P]=useState(""),[search,S]=useState(""),[kind,K]=useState<Kind|null>(null),[date,DateSet]=useState(dayKey(new Date())),[time,T]=useState("09:00"),[notes,N]=useState("");
 const week=monday(selected),end=shift(week,7);const range={from:week.getTime(),to:end.getTime()};
 const diary=useQuery({queryKey:["diary",range.from,range.to],queryFn:()=>client.properties.listSchedules(range),enabled:mode==="diary"});
 const properties=useQuery(orpc.properties.list.queryOptions({input:{includeArchived:false,limit:200}})); 
 const bookings=useQuery({queryKey:["diary","website-bookings"],queryFn:()=>client.bookings.list({status:"all",limit:200}),enabled:admin&&mode==="bookings"});
 const focus=useQuery({...orpc.bookings.get.queryOptions({input:{id:params.bookingId??""}}),enabled:admin&&mode==="bookings"&&!!params.bookingId});
 const entries=diary.data??[],daily=entries.filter(r=>dayKey(new Date(r.scheduledFor))===dayKey(selected));
 const visible=properties.data?.filter(p=>[p.addressLine1,p.postcode,p.city].filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase().trim()))??[];
 const chosen=properties.data?.find(p=>p.id===propertyId);
 const refresh=async()=>{await cache.invalidateQueries();};
 function begin(row?:Appointment){E(row??null);P(row?.propertyId??"");K(row?types.find(v=>v===row.type)??null:null);DateSet(row?dayKey(new Date(row.scheduledFor)):dayKey(selected));T(row?timeKey(new Date(row.scheduledFor)):"09:00");N(row?.notes??"");S("");F(true);}
 const save=()=>work.run(async()=>{const when=validDate(date,time);if(!when||!kind||!propertyId)throw Error("Choose a property, inspection type and valid date/time.");if(notes.length>1000)throw Error("Notes must be 1,000 characters or fewer.");if(editing)await client.properties.reschedule({id:editing.id,type:kind,scheduledFor:when.getTime(),notes:notes.trim()||null});else await client.properties.schedule({propertyId,type:kind,scheduledFor:when.getTime(),notes:notes.trim()||null});D(when);F(false);await refresh();});
 const cancel=(r:Appointment)=>Alert.alert("Cancel appointment?","The appointment will remain in the diary as cancelled. This does not cancel a separate website booking.",[{text:"Keep appointment",style:"cancel"},{text:"Cancel appointment",style:"destructive",onPress:()=>void work.run(async()=>{await client.properties.cancelSchedule({id:r.id});await refresh();})}]);
 return <Screen compact title="Diary management" subtitle="Plan and manage inspections" refreshing={diary.isRefetching||bookings.isRefetching} onRefresh={()=>void (mode==="diary"?diary.refetch():Promise.all([bookings.refetch(),params.bookingId?focus.refetch():null]))}>
 <Action kind="quiet" icon="chevron-back" label={form?"Cancel editing":"Back to account"} onPress={()=>form?F(false):router.back()}/>
 {!form&&admin&&<Choices values={["diary","bookings"] as const} value={mode} onChange={v=>{if(v)M(v);}}/>}
 {work.error&&<Line>{work.error}</Line>}
 {form?<Panel><Section title={editing?"Edit appointment":"New appointment"}/>{editing?<Line>{editing.addressLine1}</Line>:<>
 <Field label="Find property" value={search} onChange={S}/><QueryState loading={properties.isPending} error={properties.isError} retry={()=>void properties.refetch()}/>
 {chosen&&<Line>Selected: {chosen.addressLine1}</Line>}
 {visible.filter(p=>!chosen||p.id!==chosen.id).slice(0,12).map(p=><Pressable key={p.id} accessibilityRole="button" onPress={()=>P(p.id)} style={{minHeight:44,borderBottomWidth:1,borderBottomColor:c.border,justifyContent:"center"}}><Line>{p.addressLine1}</Line><Line muted>{p.postcode}</Line></Pressable>)}
 {!visible.length&&<Line muted>No matching property.</Line>}</>}
 <Section title="Inspection type"/><Choices values={types} value={kind} onChange={K}/>
 <Field label="Date (YYYY-MM-DD)" value={date} onChange={DateSet}/><Field label="Time (HH:MM, 24 hour)" value={time} onChange={T}/><Line muted>Time is entered in this device's local time zone.</Line>
 <Field label="Access / appointment notes" value={notes} onChange={N} multiline/>
 <Action label={work.busy?"Saving…":"Save appointment"} icon="checkmark" disabled={work.busy||!propertyId||!kind||!validDate(date,time)||notes.length>1000} onPress={save}/></Panel>:mode==="bookings"?<>
 {!admin?<Line muted>Website bookings are available to administrators only.</Line>:<>
 <QueryState loading={bookings.isPending} error={bookings.isError} retry={()=>void bookings.refetch()}/>
 {params.bookingId&&<QueryState loading={focus.isPending} error={focus.isError} retry={()=>void focus.refetch()}/>}
 {focus.data&&<BookingCard key={focus.data.id} booking={focus.data} focused onChange={refresh}/>}
 <Line muted>Website requests are separate from diary appointments. Showing up to 200 recent requests.</Line>
 {bookings.data?.bookings.filter(b=>b.status!=="declined"&&b.id!==focus.data?.id).sort((a,b)=>(a.confirmedDate??a.requestedDate).localeCompare(b.confirmedDate??b.requestedDate)||(a.confirmedTime??a.requestedTime).localeCompare(b.confirmedTime??b.requestedTime)).map(b=><BookingCard key={b.id} booking={b} onChange={refresh}/>)}
 {bookings.isSuccess&&!bookings.data?.bookings.some(b=>b.status!=="declined")&&<Line muted>No website bookings.</Line>}
 </>}</>:<>
 <Panel><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
 <Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={()=>D(shift(selected,-7))} style={{width:44,height:44,alignItems:"center",justifyContent:"center"}}><Ionicons name="chevron-back" size={20} color={c.primary}/></Pressable>
 <Text style={{fontSize:15,fontWeight:"700",color:c.foreground}}>{week.toLocaleDateString("en-GB",{day:"numeric",month:"short"})} – {shift(week,6).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}</Text>
 <Pressable accessibilityRole="button" accessibilityLabel="Next week" onPress={()=>D(shift(selected,7))} style={{width:44,height:44,alignItems:"center",justifyContent:"center"}}><Ionicons name="chevron-forward" size={20} color={c.primary}/></Pressable></View>
 <View style={{flexDirection:"row",gap:3}}>{Array.from({length:7},(_,i)=>shift(week,i)).map(d=>{const active=dayKey(d)===dayKey(selected);const count=entries.filter(r=>dayKey(new Date(r.scheduledFor))===dayKey(d)&&r.status==="scheduled").length;return <Pressable key={dayKey(d)} accessibilityRole="button" accessibilityState={{selected:active}} accessibilityLabel={d.toDateString()+", "+count+" appointments"} onPress={()=>D(d)} style={{flex:1,minHeight:55,alignItems:"center",justifyContent:"center",backgroundColor:active?brand:c.background,borderRadius:3,gap:3}}><Text style={{fontSize:10,color:active?"white":c.mutedForeground}}>{d.toLocaleDateString("en-GB",{weekday:"short"})}</Text><Text style={{fontSize:15,fontWeight:"700",color:active?"white":c.foreground}}>{d.getDate()}</Text><Text style={{fontSize:10,color:active?"white":c.mutedForeground}}>{count?count+" jobs":"–"}</Text></Pressable>})}</View>
 <Action kind="quiet" label="Today" icon="today-outline" onPress={()=>D(new Date())}/></Panel>
 <Action kind="primary" icon="add" label="New appointment" onPress={()=>begin()}/>
 <Section title={selected.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"})} detail={daily.length+" appointments"}/>
 <QueryState loading={diary.isPending} error={diary.isError} retry={()=>void diary.refetch()}/>
 {diary.isSuccess&&!daily.length&&<Panel><Line muted>No appointments scheduled for this day.</Line></Panel>}
 {daily.map(r=><Panel key={r.id}><View style={{flexDirection:"row",alignItems:"center",gap:10}}><View style={{width:53}}><Text style={{fontSize:16,fontWeight:"700",color:c.primary}}>{timeKey(new Date(r.scheduledFor))}</Text></View><View style={{flex:1}}><Line>{r.addressLine1}</Line><Line muted>{reportType(r.type)} · {r.postcode}</Line></View><StatusChip status={r.status}/></View>{!!r.notes&&<Line muted>{r.notes}</Line>}<Action kind="quiet" icon="home-outline" label="Open property" onPress={()=>router.push({pathname:"/property",params:{id:r.propertyId}})}/>{!!r.reportId&&<Action kind="quiet" label="Open report" icon="document-outline" onPress={()=>router.push({pathname:"/inspection",params:{id:r.reportId!}})}/>}
 {r.status==="scheduled"&&<View style={{flexDirection:"row",gap:8}}><View style={{flex:1}}><Action kind="secondary" label="Edit" icon="create-outline" disabled={work.busy} onPress={()=>begin(r)}/></View><View style={{flex:1}}><Action kind="danger" label="Cancel" disabled={work.busy} onPress={()=>cancel(r)}/></View></View>}</Panel>)}
 </>}
 </Screen>;
}
