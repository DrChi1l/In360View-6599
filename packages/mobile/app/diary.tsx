import {useEffect,useState} from "react";
import {Alert,Pressable,Text,View} from "react-native";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Ionicons} from "@expo/vector-icons";
import {client,orpc} from "@/lib/api";
import {Action,Line,Panel,QueryState,Screen,Section,StatusChip,reportType} from "@/components/mobile-ui";
import {Choices,Field,useWork} from "@/components/editor-ui";
import {useColors} from "@/hooks/use-colors";
type Kind="check_in"|"check_out"|"mid_term"|"inventory_only";
type Booking=Awaited<ReturnType<typeof client.bookings.get>>;
type OfficeVisit=Awaited<ReturnType<typeof client.bookings.diary>>[number];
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
 const c=useColors();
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
   <Text style={{color:current.status==="new"?c.foreground:c.primary,fontSize:11,fontWeight:"700",backgroundColor:current.status==="new"?c.secondary:c.accent,paddingVertical:5,paddingHorizontal:8,borderRadius:12,alignSelf:"flex-start"}}>{current.status==="new"?"Pending":current.status==="done"?"Completed":current.status==="confirmed"?"Confirmed":current.status}</Text>
  </View>
  <Line>{current.status==="new"?`Requested: ${b.requestedDate} · ${requestedTime} (${zone})`:`${current.confirmedDate??b.requestedDate} · ${current.confirmedTime??requestedTime} (${zone})`}</Line>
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
function PendingRequestCard({booking,onChange}:{booking:Booking;onChange:()=>Promise<unknown>}){
 const [expanded,setExpanded]=useState(false);
 const c=useColors();
 if(expanded)return <><BookingCard booking={booking} onChange={onChange}/><Action kind="quiet" label="Close request details" icon="chevron-up" onPress={()=>setExpanded(false)}/></>;
 const time=booking.requestedTime.padStart(5,"0");
 const date=new Date(booking.requestedDate+"T12:00:00");
 const dateLabel=Number.isFinite(+date)?date.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"}):booking.requestedDate;
 return <Panel>
  <Pressable accessibilityRole="button" accessibilityLabel={"Review request for "+booking.propertyAddress} onPress={()=>setExpanded(true)}
    style={{flexDirection:"row",alignItems:"center",gap:10,minHeight:44}}>
   <View style={{flex:1,gap:3}}>
    <Line>{booking.propertyAddress}</Line>
    <Line muted>{booking.inspectionType??"Inspection"} · {dateLabel}, {time}</Line>
   </View>
   <Text style={{color:c.foreground,fontSize:11,fontWeight:"700",borderColor:c.warning,paddingHorizontal:7,paddingVertical:4,borderWidth:1,borderRadius:10}}>Pending</Text>
   <Ionicons name="chevron-forward" size={16} color={c.mutedForeground}/>
  </Pressable>
 </Panel>;
}
function OfficeVisitCard({visit,time,onChange,scope}:{visit:OfficeVisit;time:string;onChange:()=>Promise<unknown>;scope?:string}){
 const [expanded,setExpanded]=useState(false);
 const details=useQuery({...orpc.bookings.get.queryOptions({input:{id:visit.id}}),queryKey:["diary",scope,"office-visit",visit.id],enabled:expanded});
 return expanded&&details.data?<BookingCard booking={details.data} onChange={onChange}/>:<Panel>
 <View style={{flexDirection:"row",justifyContent:"space-between",gap:8}}>
 <View style={{flex:1}}><Line>{time} · {visit.address}</Line><Line muted>{visit.inspectionType??"Inspection"} · {visit.reference}</Line></View>
 <StatusChip status={visit.status==="done"?"completed":"confirmed"}/>
 </View>
 {expanded?<QueryState loading={details.isPending} error={details.isError} retry={()=>void details.refetch()}/>:<Action kind="quiet" label="Booking details" icon="chevron-forward" onPress={()=>setExpanded(true)}/>}
 </Panel>;
}
export default function Diary(){
 const router=useRouter(),cache=useQueryClient(),c=useColors(),work=useWork();const params=useLocalSearchParams<{mode?:string;bookingId?:string}>();
 const me=useQuery(orpc.account.me.queryOptions());const admin=me.data?.role==="admin";
 const [showRequests,setShowRequests]=useState(params.mode==="bookings");
 useEffect(()=>{if(params.mode==="bookings"&& !params.bookingId)setShowRequests(true);},[params.mode,params.bookingId]);
 const [selected,D]=useState(()=>new Date());const [form,F]=useState(false),[editing,E]=useState<Appointment|null>(null);
 const [propertyId,P]=useState(""),[search,S]=useState(""),[kind,K]=useState<Kind|null>(null),[date,DateSet]=useState(dayKey(new Date())),[time,T]=useState("09:00"),[notes,N]=useState("");
 const month=new Date(selected.getFullYear(),selected.getMonth(),1);
 const weekCount=Math.ceil(((month.getDay()+6)%7+new Date(month.getFullYear(),month.getMonth()+1,0).getDate())/7);
 const first=monday(month),end=shift(first,weekCount*7),today=dayKey(new Date()),selectedKey=dayKey(selected);
 const range={from:first.getTime(),to:end.getTime()};
 const diary=useQuery({queryKey:["diary",me.data?.id,range.from,range.to],queryFn:()=>client.properties.listSchedules(range),enabled:!!me.data});
 const properties=useQuery({...orpc.properties.list.queryOptions({input:{includeArchived:false,limit:200}}),enabled:form});
 const visits=useQuery({queryKey:["diary",me.data?.id,"office-visits",range.from,range.to],queryFn:()=>client.bookings.diary(range),enabled:admin});
 const bookings=useQuery({queryKey:["diary",me.data?.id,"website-bookings"],queryFn:()=>client.bookings.list({status:"new",limit:200}),enabled:admin});
 const focus=useQuery({...orpc.bookings.get.queryOptions({input:{id:params.bookingId??""}}),queryKey:["diary",me.data?.id,"focus",params.bookingId],enabled:admin&&!!params.bookingId});
 const calendarBookings=bookings.data?.bookings??[];
 const pending=calendarBookings.filter(b=>b.status==="new"&&b.id!==focus.data?.id).sort((a,b)=>a.requestedDate.localeCompare(b.requestedDate)||a.requestedTime.padStart(5,"0").localeCompare(b.requestedTime.padStart(5,"0")));
 const entries=diary.data??[];
 type Entry={time:string;row:Appointment;booking?:never;visit?:never}|{time:string;booking:Booking;row?:never;visit?:never}|{time:string;visit:OfficeVisit;row?:never;booking?:never};
 const byDay=new Map<string,Entry[]>();
 function add(key:string,entry:Entry){const group=byDay.get(key);if(group)group.push(entry);else byDay.set(key,[entry]);}
 for(const row of entries){const d=new Date(row.scheduledFor);add(dayKey(d),{row,time:timeKey(d)});}
 for(const booking of calendarBookings){
  if(booking.status==="new")add(booking.requestedDate,{booking,time:booking.requestedTime.padStart(5,"0")});
 }
 // A website confirmation is a separate source. The API has no shared
 // appointment/booking ID, so never guess that two records represent one job.
 for(const visit of visits.data??[]){const d=new Date(visit.scheduledFor);add(dayKey(d),{visit,time:timeKey(d)});}
 const daily=(byDay.get(selectedKey)??[]).slice().sort((a,b)=>a.time.localeCompare(b.time));
 const scheduled=daily.filter(e=>e.row?.status==="scheduled"||e.visit?.status==="confirmed").length;
 const requested=daily.filter(e=>e.booking?.status==="new").length;
 const refreshScreen=()=>void Promise.all([diary.refetch(),...(admin?[bookings.refetch(),visits.refetch(),...(params.bookingId?[focus.refetch()]:[])]:[])]);
 const visible=properties.data?.filter(p=>[p.addressLine1,p.postcode,p.city].filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase().trim()))??[];
 const chosen=properties.data?.find(p=>p.id===propertyId);
 const refresh=async()=>{await cache.invalidateQueries();};
 function begin(row?:Appointment){E(row??null);P(row?.propertyId??"");K(row?types.find(v=>v===row.type)??null:null);DateSet(row?dayKey(new Date(row.scheduledFor)):dayKey(selected));T(row?timeKey(new Date(row.scheduledFor)):"09:00");N(row?.notes??"");S("");F(true);}
 const save=()=>work.run(async()=>{const when=validDate(date,time);if(!when||!kind||!propertyId)throw Error("Choose a property, inspection type and valid date/time.");if(notes.length>1000)throw Error("Notes must be 1,000 characters or fewer.");if(editing)await client.properties.reschedule({id:editing.id,type:kind,scheduledFor:when.getTime(),notes:notes.trim()||null});else await client.properties.schedule({propertyId,type:kind,scheduledFor:when.getTime(),notes:notes.trim()||null});D(when);F(false);await refresh();});
 const cancel=(r:Appointment)=>Alert.alert("Cancel appointment?","The appointment will remain in the diary as cancelled. This does not cancel a separate website booking.",[{text:"Keep appointment",style:"cancel"},{text:"Cancel appointment",style:"destructive",onPress:()=>void work.run(async()=>{await client.properties.cancelSchedule({id:r.id});await refresh();})}]);
 return <Screen title="Diary management" subtitle={admin?"Appointments and website bookings in one place":"Plan and manage your inspections"} refreshing={diary.isRefetching||bookings.isRefetching||visits.isRefetching||focus.isRefetching} onRefresh={refreshScreen}>
 {form&&<Action kind="quiet" icon="chevron-back" label="Back to diary" onPress={()=>F(false)}/>}
 {work.error&&<Line>{work.error}</Line>}
 {form?<Panel><Section title={editing?"Edit appointment":"New appointment"}/>{editing?<Line>{editing.addressLine1}</Line>:<>
 <Field label="Find property" value={search} onChange={S}/><QueryState loading={properties.isPending} error={properties.isError} retry={()=>void properties.refetch()}/>
 {chosen&&<Line>Selected: {chosen.addressLine1}</Line>}
 {visible.filter(p=>!chosen||p.id!==chosen.id).slice(0,12).map(p=><Pressable key={p.id} accessibilityRole="button" onPress={()=>P(p.id)} style={{minHeight:44,borderBottomWidth:1,borderBottomColor:c.border,justifyContent:"center"}}><Line>{p.addressLine1}</Line><Line muted>{p.postcode}</Line></Pressable>)}
 {!visible.length&&<Line muted>No matching property.</Line>}</>}
 <Section title="Inspection type"/><Choices values={types} value={kind} onChange={K}/>
 <Field label="Date (YYYY-MM-DD)" value={date} onChange={DateSet}/><Field label="Time (HH:MM, 24 hour)" value={time} onChange={T}/><Line muted>Time is entered in this device's local time zone.</Line>
 <Field label="Access / appointment notes" value={notes} onChange={N} multiline/>
 <Action label={work.busy?"Saving…":"Save appointment"} icon="checkmark" disabled={work.busy||!propertyId||!kind||!validDate(date,time)||notes.length>1000} onPress={save}/></Panel>:<>
 <Panel>
 <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:6}}>
 <Text accessibilityRole="header" style={{flex:1,fontSize:19,fontWeight:"700",color:c.foreground}}>{month.toLocaleDateString("en-GB",{month:"long",year:"numeric"})}</Text>
 {([-1,1] as const).map(dir=><Pressable key={dir} accessibilityRole="button" accessibilityLabel={dir<0?"Previous month":"Next month"} onPress={()=>D(new Date(month.getFullYear(),month.getMonth()+dir,1))} style={{width:44,height:44,alignItems:"center",justifyContent:"center",borderRadius:12,backgroundColor:c.accent}}><Ionicons name={dir<0?"chevron-back":"chevron-forward"} size={18} color={c.primary}/></Pressable>)}
 </View>
 <View style={{flexDirection:"row",gap:2}}>{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d=><Text key={d} style={{flex:1,textAlign:"center",fontSize:10,fontWeight:"700",color:c.mutedForeground,paddingVertical:5}}>{d}</Text>)}</View>
 {Array.from({length:weekCount},(_,week)=><View key={week} style={{flexDirection:"row",gap:2}}>{Array.from({length:7},(_,i)=>{
  const d=shift(first,week*7+i),key=dayKey(d),active=key===selectedKey,isToday=key===today,inMonth=d.getMonth()===month.getMonth();
  const list=byDay.get(key)??[],jobs=list.filter(e=>e.row?.status==="scheduled"||e.visit?.status==="confirmed").length,requests=list.filter(e=>e.booking?.status==="new").length;
  const ink=active?c.primaryForeground:c.foreground;
  return <Pressable key={key} accessibilityRole="button" accessibilityState={{selected:active}} accessibilityLabel={d.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"})+(isToday?", today":"")+`, ${jobs} scheduled, ${requests} pending, ${list.length} total`} onPress={()=>D(d)} style={{flex:1,minHeight:44,alignItems:"center",justifyContent:"center",backgroundColor:active?c.primary:inMonth?c.background:c.card,borderWidth:1,borderColor:!active&&isToday?c.primary:"transparent",borderRadius:8,gap:3}}>
   <Text style={{fontSize:13,fontWeight:active||isToday?"700":"500",color:active||inMonth?ink:c.mutedForeground}}>{d.getDate()}</Text>
   <View style={{height:6,flexDirection:"row",gap:4}}>{jobs>0&&<View style={{width:6,height:6,borderRadius:3,backgroundColor:active?ink:c.primary}}/>}{requests>0&&<View style={{width:6,height:6,borderRadius:3,borderWidth:1.5,borderColor:active?ink:c.warning}}/>}{list.length>0&&!jobs&&!requests&&<View style={{width:6,height:2,alignSelf:"center",backgroundColor:active?ink:c.mutedForeground}}/>}</View>
  </Pressable>;
 })}</View>)}
 <View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between"}}>
 <View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:8}}>
 <View style={{alignItems:"center",flexDirection:"row",gap:4}}><View style={{width:6,height:6,borderRadius:3,backgroundColor:c.primary}}/><Line muted>Scheduled</Line></View>
 {admin&&<View style={{alignItems:"center",flexDirection:"row",gap:4}}><View style={{width:6,height:6,borderRadius:3,borderWidth:1.5,borderColor:c.warning}}/><Line muted>Pending request</Line></View>}
 </View><Action kind="quiet" label="Today" icon="today-outline" onPress={()=>D(new Date())}/></View>
 </Panel>
 <View style={{flexDirection:"row",gap:8}}>
  <View style={{flex:1}}><Action kind="primary" icon="add" label="New appointment" onPress={()=>begin()}/></View>
  {admin&&bookings.isSuccess&&<View style={{flex:1}}><Action kind="secondary" icon="mail-outline" label={showRequests?`Hide requests (${pending.length})`:`Pending requests (${pending.length})`} onPress={()=>setShowRequests(!showRequests)}/></View>}
 </View>
 <QueryState loading={me.isPending} error={me.isError} retry={()=>void me.refetch()}/>
 {admin&&<>
 <QueryState loading={visits.isPending} error={visits.isError} retry={()=>void visits.refetch()}/>
 <QueryState loading={bookings.isPending} error={false} retry={()=>void bookings.refetch()}/>
 {bookings.isError&&<Panel><Line>Website bookings couldn't be refreshed.</Line><Action kind="quiet" label="Retry website bookings" onPress={()=>void bookings.refetch()}/></Panel>}
 {params.bookingId&&<QueryState loading={focus.isPending} error={focus.isError} retry={()=>void focus.refetch()}/>}
 {focus.data&&<BookingCard key={focus.data.id} booking={focus.data} focused onChange={refresh}/>}
 {showRequests&&bookings.isSuccess&&<>{!pending.length&&<Panel><Line muted>No pending requests in the latest bookings.</Line></Panel>}{pending.map(b=><PendingRequestCard key={"pending-"+b.id} booking={b} onChange={refresh}/>)}</>}
 {(bookings.data?.counts.new??0)>200&&<Line muted>Showing the 200 most recent pending website requests.</Line>}
 </>}
 <Section title={selected.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"})} detail={`${scheduled} scheduled${admin?` · ${requested} pending`:""}`}/>
 <Line muted>{admin?"Scheduled times use your device’s time zone. Requests use the property’s local time.":"Times use your device’s time zone."}</Line>
 <QueryState loading={!!me.data&&diary.isPending} error={diary.isError} retry={()=>void diary.refetch()}/>
 {diary.isSuccess&&(!admin||(bookings.isSuccess&&visits.isSuccess))&&!daily.length&&<Panel><Line muted>Nothing in the diary for this day.</Line></Panel>}
 {daily.map(entry=>{if(focus.data&&(entry.booking?.id===focus.data.id||entry.visit?.id===focus.data.id))return null;if(entry.visit)return <OfficeVisitCard key={"visit-"+entry.visit.id} scope={me.data?.id} visit={entry.visit} time={entry.time} onChange={refresh}/>;if(entry.booking)return showRequests?null:<PendingRequestCard key={"booking-"+entry.booking.id} booking={entry.booking} onChange={refresh}/>;const r=entry.row;return <Panel key={r.id}><View style={{flexDirection:"row",alignItems:"center",gap:10}}><View style={{width:53}}><Text style={{fontSize:16,fontWeight:"700",color:c.primary}}>{timeKey(new Date(r.scheduledFor))}</Text></View><View style={{flex:1}}><Line>{r.addressLine1}</Line><Line muted>{reportType(r.type)} · {r.postcode}</Line></View><StatusChip status={r.status}/></View>{!!r.notes&&<Line muted>{r.notes}</Line>}<Action kind="quiet" icon="home-outline" label="Open property" onPress={()=>router.push({pathname:"/property",params:{id:r.propertyId}})}/>
 {r.status==="scheduled"&&<View style={{flexDirection:"row",gap:8}}><View style={{flex:1}}><Action kind="secondary" label="Edit" icon="create-outline" disabled={work.busy} onPress={()=>begin(r)}/></View><View style={{flex:1}}><Action kind="danger" label="Cancel" disabled={work.busy} onPress={()=>cancel(r)}/></View></View>}</Panel>})}
 </>}
 </Screen>;
}
