import {useNetworkState} from "expo-network";
import {useEffect,useState} from "react";
import {Alert,Image,Keyboard,Linking,View,Text,Pressable} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {client} from "@/lib/api";
import {assertNoPendingOfflineReport} from "@/lib/offline";
import {ITEM_PHOTO_LIMIT} from "../../web/src/api/lib/evidence-photo-limits";
import {Screen,Panel,Line,Action,QueryState,reportType,Section,NavRow,Progress,StatusChip} from "@/components/mobile-ui";
import {useColors} from "@/hooks/use-colors";
import {Field,Choices,useWork} from "@/components/editor-ui";
import {SwipeDelete} from "@/components/swipe-delete";
import {MidTermCover} from "@/components/mid-term-cover";
import {appendGuruNote,guruNote,observationsForItem,tidyGuruNote} from "../../web/src/web/lib/guru";
import {midTermSections,checklistRoomType} from "../../web/src/api/lib/mid-term";
const grades=["excellent","good","fair","poor","damaged","na"] as const;
const cleans=["clean","generally_clean","fair","poor","very_poor","na"] as const;
type Grade=typeof grades[number];type Clean=typeof cleans[number];
type Detail=Awaited<ReturnType<typeof client.reports.get>>;
type Room=Detail["rooms"][number];type Item=Room["items"][number];
const confirm=(title:string,fn:()=>void)=>Alert.alert(title,"This action cannot be undone.",[{text:"Cancel",style:"cancel"},{text:"Continue",style:"destructive",onPress:fn}]);
function PhotoActions({reportId,roomId,itemId,count,disabled=false,beforeOpen}:{reportId:string;roomId?:string;itemId?:string;count:number;disabled?:boolean;beforeOpen?:(next:()=>void)=>void}){
 const router=useRouter();const full=!!itemId&&count>=ITEM_PHOTO_LIMIT;
 const open=(source:"camera"|"library")=>{const next=()=>router.push({pathname:"/capture",params:{reportId,...(roomId?{roomId}:{}),...(itemId?{itemId}:{}),source}});if(beforeOpen)beforeOpen(next);else next();};
 return <Panel><Section title={itemId?"Item photographs":"Evidence photographs"} detail={itemId?`${count} / ${ITEM_PHOTO_LIMIT} photos saved`:count+" photos saved"}/><View style={{flexDirection:"row",gap:8}}><View style={{flex:1}}><Action icon="camera-outline" label="Take photos" disabled={disabled||full} onPress={()=>open("camera")}/></View><View style={{flex:1}}><Action kind="secondary" icon="images-outline" label="Upload photos" disabled={disabled||full} onPress={()=>open("library")}/></View></View>{full&&<Line muted>Photo limit reached. Remove a photograph to make space.</Line>}{itemId&&!full&&<Line muted>Capture or select multiple photos before saving.</Line>}</Panel>;
}
function Editor({room,item,reportId,refresh,locked,onSaved,onNext,nextLabel}:{room:Room;item?:Item;reportId:string;refresh:()=>Promise<unknown>;locked:boolean;onSaved:(roomPatch:Partial<Room>,itemPatches?:Array<{id:string}&Partial<Item>>)=>void;onNext:()=>void;nextLabel:string}){
 const source=item??room;const c=useColors();const work=useWork();const [name,N]=useState(source.name);const [condition,C]=useState<Grade|null>(grades.find(v=>v===source.condition)??null);const [cleanliness,L]=useState<Clean|null>(cleans.find(v=>v===source.cleanliness)??null);const [notes,T]=useState(source.notes??"");const [description,D]=useState(item?.description??"");const [done,F]=useState(room.completed);const [qty,Q]=useState(String(item?.quantity??1));const [change,H]=useState<"unchanged"|"changed"|"damaged"|"missing"|"cleaning_required"|null>(item?.changeStatus as any??null);
 const [guruOpen,setGuruOpen]=useState(false);const [observed,setObserved]=useState<string[]>([]);const options=observationsForItem(name);const suggested=guruNote(condition,cleanliness,observed.filter(v=>options.includes(v)));const combined=appendGuruNote(notes,suggested);
 const save=(advance:boolean)=>work.run(async()=>{const values={id:source.id,name,condition,cleanliness,notes};if(item){const quantity=Number(qty);if(!Number.isInteger(quantity)||quantity<0||quantity>99)throw Error("Quantity must be 0–99.");const fields={...values,description,quantity,changeStatus:change};const saved=await client.inspection.updateItem(fields);onSaved({},[{...fields,...saved,id:item.id}]);}else{const fields={...values,completed:advance||done};const saved=await client.inspection.updateRoom(fields);onSaved({...fields,...saved});F(fields.completed);}if(advance)onNext();});
 if(locked)return <Panel><Line>{source.name}</Line><Line muted>{source.condition??"Not assessed"} · {source.cleanliness??"Not assessed"}</Line><Line>{item?.description??""} {source.notes??""}</Line></Panel>;
 return <Panel><Field label={item?"Item name":"Room name"} value={name} onChange={N}/><Section title="Condition"/><Choices values={grades} value={condition} onChange={C}/><Section title="Cleanliness"/><Choices values={cleans} value={cleanliness} onChange={L}/>{item&&<><Field label="Quantity" value={qty} onChange={Q}/><Field label="Description" value={description} onChange={D} multiline clearable/><Line>Change since previous inspection (optional)</Line><Choices values={["unchanged","changed","damaged","missing","cleaning_required"] as const} value={change} onChange={H}/></>}<Field label="Observations" value={notes} onChange={T} multiline clearable/><Action kind="secondary" icon="sparkles-outline" label="Guru Smart Fill" onPress={()=>setGuruOpen(v=>!v)}/>{guruOpen&&<Panel><Line muted>Select only observations you personally verified. Guru will not infer defects or ratings from photos.</Line><View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{options.map(o=><Pressable key={o} accessibilityRole="button" accessibilityState={{selected:observed.includes(o)}} onPress={()=>setObserved(prev=>prev.includes(o)?prev.filter(v=>v!==o):[...prev,o])} style={{padding:8,minHeight:36,borderRadius:4,borderWidth:1,borderColor:c.border,backgroundColor:observed.includes(o)?c.primary:c.card}}><Text style={{fontSize:12,color:observed.includes(o)?c.primaryForeground:c.primary}}>{o}</Text></Pressable>)}</View><Line>{suggested||"Choose ratings or observations to generate a note."}</Line><Action label="Add suggested note" disabled={!suggested||combined===notes||combined.length>4000} onPress={()=>{T(combined);setObserved([]);setGuruOpen(false);}}/><Action kind="secondary" label="Tidy existing wording" disabled={!notes.trim()||tidyGuruNote(notes)===notes} onPress={()=>T(tidyGuruNote(notes))}/></Panel>}{!item&&<Action kind="secondary" icon={done?"checkmark-circle":"ellipse-outline"} label={done?"Room marked complete":"Mark room complete"} onPress={()=>F(!done)}/>}<Action kind="primary" icon="arrow-forward" label={work.busy?"Saving…":nextLabel} disabled={work.busy||!name.trim()} onPress={()=>void save(true)}/><Action kind="secondary" icon="checkmark" label="Save changes" disabled={work.busy||!name.trim()} onPress={()=>void save(false)}/><Action kind="danger" label={item?"Remove item":"Remove room"} disabled={work.busy} onPress={()=>confirm("Remove "+source.name+"?",()=>work.run(async()=>{if(item)await client.inspection.removeItem({id:item.id});else await client.inspection.removeRoom({id:room.id});await refresh();}))}/>{work.error&&<Line>{work.error}</Line>}</Panel>;
}
function ChecklistEditor({room,locked,onSaved,onNext,nextLabel,onDirty,reportId,photos,onDelete,deleting,onRemoveSection}:{room:Room;locked:boolean;onSaved:(roomPatch:Partial<Room>,itemPatches?:Array<{id:string}&Partial<Item>>)=>void;onNext:()=>void;nextLabel:string;onDirty:(dirty:boolean)=>void;reportId:string;photos:Detail["photos"];onDelete:(item:Item,after?:()=>void)=>void;deleting:boolean;onRemoveSection:()=>void}){
 const template=midTermSections.find(s=>s.name===room.name);const c=useColors();
 const work=useWork();
 const [edits,setEdits]=useState<Record<string,{description?:string|null;notes?:string|null}>>({});
 const [complete,setComplete]=useState(room.completed);
 const changed=Object.keys(edits).length>0||complete!==room.completed;
 useEffect(()=>{onDirty(changed);},[changed,onDirty]);
 const remove=(item:Item)=>{Keyboard.dismiss();onDelete(item,()=>setEdits(prev=>{const next={...prev};delete next[item.id];return next;}));};
 function patch(id:string,fields:{description?:string|null;notes?:string|null}){setEdits(prev=>({...prev,[id]:{...prev[id],...fields}}));onDirty(true);}
 const save=(advance:boolean,after?:()=>void)=>work.run(async()=>{const completed=advance||complete;const items=Object.entries(edits).map(([id,fields])=>({id,...fields}));await client.inspection.saveRoomBatch({roomId:room.id,room:{completed},items});onSaved({completed},items);setComplete(completed);setEdits({});onDirty(false);if(advance)onNext();else after?.();});
 const assessed=room.items.filter(i=>{const options=template?.rows.find(r=>r.name===i.name)?.options??[];const v=edits[i.id]?.description===undefined?i.description:edits[i.id].description;return options.length?!!v&&options.includes(v):!!(edits[i.id]?.notes??i.notes)?.trim();}).length;
 return <>
 {!locked&&<Panel><Progress value={assessed} total={room.items.length}/><Line muted>Record only what was actually checked or observed. Delete an unwanted point using its bin. Other unsaved section edits are retained.</Line></Panel>}
 {room.items.map(original=>{const item={...original,...edits[original.id]};const options=template?.rows.find(row=>row.name===item.name)?.options??[];
 const card=<Panel><View style={{flexDirection:"row",alignItems:"center",gap:8}}><Text style={{flex:1,fontSize:16,fontWeight:"600",color:c.foreground}}>{item.name}</Text>{!locked&&<Pressable accessibilityRole="button" accessibilityLabel={"Delete "+item.name} disabled={work.busy||deleting} onPress={()=>remove(original)} hitSlop={8} style={{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center",opacity:deleting?.4:1}}><Ionicons name="trash-outline" size={20} color={c.destructive}/></Pressable>}</View>
 {locked?<><Line>{item.description??"Not recorded"}</Line>{!!item.notes&&<Line muted>{item.notes}</Line>}</>:<>
 {!!options.length&&<Choices values={options} value={item.description&&options.includes(item.description)?item.description:null} onChange={v=>patch(item.id,{description:v})}/>}
 {item.description&&!options.includes(item.description)&&<Line muted>Existing entry: {item.description}</Line>}
 <Field label={options.length?"Observations (optional)":"Details / repairs needed"} value={item.notes??""} onChange={v=>patch(item.id,{notes:v})} multiline clearable/>
 {(item.description||item.notes)&&<Action kind="quiet" icon="close-circle-outline" label="Clear this point’s answers" disabled={work.busy||deleting} onPress={()=>patch(item.id,{description:null,notes:null})}/>}
 </>}{!locked&&<PhotoActions reportId={reportId} roomId={room.id} itemId={item.id} count={photos.filter(p=>p.itemId===item.id).length} disabled={work.busy||deleting} beforeOpen={next=>{if(changed)void save(false,next);else next();}}/>}</Panel>;return <View key={item.id}>{card}</View>;})}
 {!locked&&<Panel><Action kind="secondary" icon={complete?"checkmark-circle":"ellipse-outline"} label={complete?"Section reviewed":"Mark section reviewed"} disabled={work.busy} onPress={()=>{setComplete(v=>!v);onDirty(true);}}/>
 <Action kind="primary" icon="arrow-forward" label={work.busy?"Saving…":nextLabel} disabled={work.busy||deleting} onPress={()=>void save(true)}/><Action kind="secondary" icon="checkmark" label="Save section" disabled={work.busy||deleting||!changed} onPress={()=>void save(false)}/>
 <Action kind="danger" icon="trash-outline" label="Remove entire section" disabled={work.busy||deleting} onPress={onRemoveSection}/>
 {work.error&&<Line>{work.error}</Line>}</Panel>}
 </>;
}
function InspectionSummary({data,locked,isChecklist,done,total,continueInspection,openDelivery,onOpenPdf}:{data:Detail;locked:boolean;isChecklist:boolean;done:number;total:number;continueInspection:()=>void;openDelivery:()=>void;onOpenPdf?:()=>void}){
 const c=useColors();
 const location=[data.property.city,data.property.postcode==="—"?null:data.property.postcode].filter(Boolean).join(" · ");
 const date=new Date(data.report.inspectionDate).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});
 return <View style={{padding:16,gap:13,borderRadius:16,backgroundColor:c.card,borderColor:c.border,borderWidth:1}}>
  <View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8}}>
   <Text style={{color:c.mutedForeground,fontSize:11,fontWeight:"700",letterSpacing:1}}>{locked?"READ-ONLY RECORD":isChecklist?"INSPECTION CHECKLIST":"INSPECTION OVERVIEW"}</Text>
   <StatusChip status={data.report.status}/>
  </View>
  <View style={{gap:4}}>
   {!!location&&<Line muted>{location}</Line>}
   <Line>{date} · {data.report.tenantPresent?"Tenant present":"Tenant not present"}</Line>
   {!!data.property.landlordName&&<Line muted>Landlord: {data.property.landlordName}</Line>}
   {!!data.property.tenantName&&<Line muted>Tenant: {data.property.tenantName}</Line>}
  </View>
  {locked?<>
   <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
    <View style={{paddingVertical:7,paddingHorizontal:10,borderRadius:8,backgroundColor:c.secondary,flexDirection:"row",alignItems:"center",gap:6}}><Ionicons name={isChecklist?"list-outline":"home-outline"} size={15} color={c.foreground}/><Line>{total} {isChecklist?(total===1?"section":"sections"):(total===1?"room":"rooms")}</Line></View>
    <View style={{paddingVertical:7,paddingHorizontal:10,borderRadius:8,backgroundColor:c.secondary,flexDirection:"row",alignItems:"center",gap:6}}><Ionicons name="images-outline" size={15} color={c.foreground}/><Line>{data.photos.length} {data.photos.length===1?"photo":"photos"}</Line></View>
   </View>
   {onOpenPdf&&<Action kind="primary" icon="document-text-outline" label="Open final PDF" onPress={onOpenPdf}/>}
   <Action kind={onOpenPdf?"quiet":"primary"} icon={onOpenPdf?"shield-checkmark-outline":"document-text-outline"} label={onOpenPdf?"Signatures & delivery":"View PDF & signatures"} onPress={openDelivery}/>
  </>:<>
   <Progress value={done} total={total}/>
   {data.report.status!=="draft"&&done!==total&&<Line muted>Some sections were not marked complete. Section progress is separate from report status.</Line>}
   <Line muted>{data.photos.length} evidence photos</Line>
   {done<total&&<Action kind="primary" icon="arrow-forward" label="Continue inspection" onPress={continueInspection}/>}
  </>}
 </View>;
}

function RecordedRooms({rooms,openRoom}:{rooms:Detail["rooms"];openRoom:(id:string)=>void}){
 const c=useColors();
 return <View style={{borderColor:c.border,borderWidth:1,borderRadius:14,backgroundColor:c.card,overflow:"hidden"}}>
  {rooms.map((r,i)=><Pressable key={r.id} accessibilityRole="button" onPress={()=>openRoom(r.id)}
   style={({pressed})=>({flexDirection:"row",alignItems:"center",minHeight:64,paddingHorizontal:12,paddingVertical:10,gap:11,
    borderTopWidth:i>0?1:0,borderColor:c.border,backgroundColor:pressed?c.secondary:c.card})}>
   <View style={{width:36,minHeight:36,borderRadius:10,backgroundColor:c.secondary,alignItems:"center",justifyContent:"center"}}><Text style={{color:c.foreground,fontSize:12,fontWeight:"700",fontVariant:["tabular-nums"]}}>{String(i+1).padStart(2,"0")}</Text></View>
   <View style={{flex:1,minWidth:0,gap:2}}><Text style={{color:c.foreground,fontSize:15,fontWeight:"700"}}>{r.name}</Text><Text style={{color:c.mutedForeground,fontSize:12,lineHeight:17}}>{r.items.length} {r.items.length===1?"item":"items"} · {r.photoCount} {r.photoCount===1?"photo":"photos"}</Text></View>
   <Ionicons name="chevron-forward" size={16} color={c.mutedForeground}/>
  </Pressable>)}
 </View>;
}

export default function Inspection(){
 const {id,roomId:initialRoom,itemId:initialItem,from}=useLocalSearchParams<{id:string;roomId?:string;itemId?:string;from?:string}>();const router=useRouter();const cache=useQueryClient();const work=useWork();const c=useColors();
 const network=useNetworkState(),offline=network.isConnected===false||network.isInternetReachable===false;
 const q=useQuery({queryKey:["inspection",id],queryFn:()=>client.reports.get({id}),enabled:!!id});const d=q.data;
 const [selected,S]=useState<string|null>(typeof initialRoom==="string"?initialRoom:null);const [itemId,J]=useState<string|null>(typeof initialItem==="string"?initialItem:null);const [newRoom,R]=useState("");const [newItem,I]=useState("");const [adding,A]=useState(false);const [overview,O]=useState(false);const [evidence,E]=useState(false);const [checklistDirty,setChecklistDirty]=useState(false);
 const invalidateOther=()=>void cache.invalidateQueries({predicate:query=>query.queryKey[0]!=="inspection",refetchType:"none"});const refresh=async()=>{await q.refetch();invalidateOther();};const room=d?.rooms.find(r=>r.id===selected);const item=room?.items.find(i=>i.id===itemId);const locked=!!d?.report.lockedAt;const checklist=room?.roomType===checklistRoomType;const isChecklist=d?.rooms.some(r=>r.roomType===checklistRoomType)??false;const done=d?.rooms.filter(r=>r.completed).length??0;const total=d?.rooms.length??0;
 const photos=d?.photos.filter(p=>item?p.itemId===item.id:room?p.roomId===room.id:true)??[];
 const back=()=>{const go=()=>{setChecklistDirty(false);A(false);E(false);O(false);if(itemId)J(null);else if(selected)S(null);else if(router.canGoBack())router.back();else if(d?.report.propertyId)router.replace({pathname:"/property",params:{id:d.report.propertyId}});else router.replace("/(tabs)/explore");};if(checklistDirty)Alert.alert("Unsaved section","Save this section before leaving, or discard your unsaved edits.",[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:go}]);else go();};
 const openGuru=()=>{if(room&&!locked)router.push({pathname:"/capture",params:{reportId:id,roomId:room.id,guru:"1",source:"review"}});};
 const openRoom=(rid:string)=>{setChecklistDirty(false);S(rid);J(null);A(false);O(false);E(false);};
 const nextRoom=room&&d?d.rooms[d.rooms.findIndex(r=>r.id===room.id)+1]:undefined;
 const nextItem=item&&room?room.items[room.items.findIndex(i=>i.id===item.id)+1]:undefined;
 const advanceRoom=()=>{if(nextRoom)openRoom(nextRoom.id);else{setChecklistDirty(false);S(null);J(null);A(false);O(false);E(false);}};
 const advanceItem=()=>{J(nextItem?.id??null);E(false);O(!nextItem);};
 const saved=(roomPatch:Partial<Room>,itemPatches:Array<{id:string}&Partial<Item>>=[])=>{if(!room)return;const patches=new Map(itemPatches.map(p=>[p.id,p]));cache.setQueryData<Detail>(["inspection",id],old=>old?{...old,pdfUrl:null,rooms:old.rooms.map(r=>r.id!==room.id?r:{...r,...roomPatch,items:r.items.map(i=>({...i,...patches.get(i.id)}))})}:old);invalidateOther();};
 const deleteItem=(target:Item,after?:()=>void)=>{if(!room||locked||work.busy)return;Keyboard.dismiss();Alert.alert("Delete "+target.name+"?","This removes the item and its attached photographs from the report.",[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>void work.run(async()=>{await client.inspection.removeItem({id:target.id});cache.setQueryData<Detail>(["inspection",id],old=>old?{...old,pdfUrl:null,photos:old.photos.filter(p=>p.itemId!==target.id),rooms:old.rooms.map(r=>r.id===room.id?{...r,photoCount:old.photos.filter(p=>p.roomId===r.id&&p.itemId!==target.id).length,items:r.items.filter(it=>it.id!==target.id)}:r)}:old);if(itemId===target.id)J(null);after?.();invalidateOther();})}]);};
 const deleteSection=()=>{if(!room||locked||work.busy)return;if(total<=1){Alert.alert("Keep at least one section","An inspection needs at least one section.");return;}Keyboard.dismiss();const target=room;Alert.alert("Remove "+target.name+"?","All points, photographs and unsaved edits in this section will be removed. This cannot be undone.",[{text:"Cancel",style:"cancel"},{text:"Remove section",style:"destructive",onPress:()=>void work.run(async()=>{await client.inspection.removeRoom({id:target.id});cache.setQueryData<Detail>(["inspection",id],old=>old?{...old,pdfUrl:null,rooms:old.rooms.filter(r=>r.id!==target.id),photos:old.photos.filter(p=>p.roomId!==target.id&&!target.items.some(i=>i.id===p.itemId))}:old);setChecklistDirty(false);S(null);J(null);invalidateOther();})}]);};
 const removal=useQuery({queryKey:["report-removal",id],queryFn:()=>client.reports.removalStatus({id}),enabled:!!d&&!room});
 const removeReport=()=>{
  if(!d||work.busy)return;
  const ref=d.report.reference??reportType(d.report.type);
  const keep=d.report.status!=="draft"||locked||d.signatures.length>0;
  Alert.alert(keep?"Archive "+ref+"?":"Remove "+ref+" from this property?",
   keep?"The report leaves active lists, but the signed or completed record and existing shared copies stay intact."
     :"An unshared draft is permanently deleted. A report used as evidence is archived instead. The property and other reports stay in place.",
   [{text:"Cancel",style:"cancel"},{text:keep?"Archive report":"Remove report",style:"destructive",onPress:()=>void work.run(async()=>{
    if(!keep){const account=await client.account.me();if(!account)throw Error("Sign in again before removing the report.");await assertNoPendingOfflineReport(account.id,id);}
    const result=await client.reports.removeFromMobile({id});
    await cache.invalidateQueries({predicate:query=>query.queryKey[0]!=="inspection",refetchType:"active"});
    cache.removeQueries({queryKey:["inspection",id],exact:true});
    router.replace({pathname:"/property",params:{id:d.report.propertyId}});
    Alert.alert(result.mode==="archived"?"Report archived":"Report deleted",result.mode==="archived"?"You can restore it from Archived reports on this property.":undefined);
   })}]);
 };
 const openOffline=()=>router.push({pathname:"/offline",params:{reportId:id,openSaved:"1",...(room?{roomId:room.id}:{}),...(item?{itemId:item.id}:{})}});
 const openDelivery=()=>router.push({pathname:"/delivery",params:{id}});
 const nextRoomLabel=nextRoom?"Complete & next section":"Complete & review report";
 const nextItemLabel=nextItem?"Save & next item":"Save & review room";
 return <Screen key={item?.id??room?.id??"overview"} compact title={item?.name??room?.name??d?.property.addressLine1??"Inspection"} subtitle={d?room?`Section ${d.rooms.findIndex(r=>r.id===room.id)+1} of ${d.rooms.length}${item?` · Item ${room.items.findIndex(i=>i.id===item.id)+1} of ${room.items.length}`:""}`:reportType(d.report.type)+" · "+(d.report.reference??d.report.status):undefined}>
 <Action kind="quiet" icon="chevron-back" label={item?"Back to room":room?"All inspection sections":from==="property"?"Back to property":"Back"} onPress={back}/>
 {offline&&<Panel><Line>No internet connection. You can keep this screen open or continue a downloaded draft. Unsaved changes from the online editor don’t move to the offline draft.</Line>{id&&<Action kind="secondary" icon="cloud-offline-outline" label="Open offline copy" disabled={checklistDirty} onPress={openOffline}/>}</Panel>}
 {!offline&&room&&!locked&&d?.report.status==="draft"&&<Action kind="quiet" icon="cloud-offline-outline" label="Work offline" disabled={checklistDirty} onPress={openOffline}/>}
 <QueryState loading={q.isPending&&!offline} error={q.isError&&!offline} retry={()=>void q.refetch()}/>{work.error&&<Line>{work.error}</Line>}{room&&!item&&nextRoom&&<Line muted>Next section: {nextRoom.name}</Line>}
 {d&&<>
 {room&&checklist?<>{!locked&&<Action icon="sparkles-outline" label="Guru – sort section photos" disabled={checklistDirty} onPress={openGuru}/>}<ChecklistEditor key={room.id} room={room} locked={locked} onSaved={saved} onNext={advanceRoom} nextLabel={nextRoomLabel} onDirty={setChecklistDirty} reportId={id} photos={d.photos} onDelete={deleteItem} deleting={work.busy} onRemoveSection={deleteSection}/>{!locked&&<PhotoActions reportId={id} roomId={room.id} count={photos.length} disabled={checklistDirty}/> }</>:item&&room?<>{!locked&&<PhotoActions reportId={id} roomId={room.id} itemId={item.id} count={photos.length}/>} {!locked&&<Action kind="secondary" icon="sparkles-outline" label="Guru – sort photos across this room" onPress={openGuru}/>}<Section title="Item assessment"/><Editor key={item.id} reportId={id} room={room} item={item} locked={locked} refresh={refresh} onSaved={saved} onNext={advanceItem} nextLabel={nextItemLabel}/></>:room?<>
 {!locked&&<Panel><Progress value={room.items.filter(i=>i.condition&&i.cleanliness).length} total={room.items.length}/><Line muted>{room.completed?"Room marked complete":"Assess items, review the room and save its completion status."}</Line></Panel>}
 {!locked&&<Panel><Action icon="sparkles-outline" label="Guru – sort room photos" onPress={openGuru}/><Line muted>Import a whole room of photographs and review Guru’s item suggestions.</Line></Panel>}
 <Section title="Room items" action={!locked?<Action kind="quiet" icon="add" label={adding?"Cancel":"Add"} onPress={()=>A(!adding)}/>:undefined}/>
 {!locked&&<Line muted>Swipe left on an item to reveal Delete.</Line>}
 {room.items.map(i=>{const count=d.photos.filter(p=>p.itemId===i.id).length;const row=<NavRow title={i.name} detail={([i.condition,i.cleanliness].filter(Boolean).map(v=>String(v).replaceAll("_"," ")).join(" · ")||"Not assessed")+" · "+`${count}/${ITEM_PHOTO_LIMIT} photos`} icon={i.condition&&i.cleanliness?"checkmark-circle-outline":"cube-outline"} onPress={()=>{J(i.id);E(false);}}/>;if(locked)return <View key={i.id}>{row}</View>;return <SwipeDelete key={i.id} disabled={work.busy} onDelete={()=>deleteItem(i)}><View style={{flexDirection:"row",alignItems:"center",gap:6,backgroundColor:c.card}}><View style={{flex:1}}>{row}</View><Pressable accessibilityRole="button" accessibilityLabel={"Take photos of "+i.name} disabled={count>=ITEM_PHOTO_LIMIT||work.busy} onPress={()=>router.push({pathname:"/capture",params:{reportId:id,roomId:room.id,itemId:i.id,source:"camera"}})} style={{padding:9,minHeight:44,justifyContent:"center",opacity:count>=ITEM_PHOTO_LIMIT?0.4:1}}><Ionicons name="camera-outline" size={22} color={c.primary}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={"Upload photos of "+i.name} disabled={count>=ITEM_PHOTO_LIMIT||work.busy} onPress={()=>router.push({pathname:"/capture",params:{reportId:id,roomId:room.id,itemId:i.id,source:"library"}})} style={{padding:9,minHeight:44,justifyContent:"center",opacity:count>=ITEM_PHOTO_LIMIT?0.4:1}}><Ionicons name="images-outline" size={22} color={c.primary}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={"Delete "+i.name} disabled={work.busy} onPress={()=>deleteItem(i)} style={{padding:10,minHeight:44,justifyContent:"center"}}><Ionicons name="trash-outline" size={20} color={c.destructive}/></Pressable></View></SwipeDelete>;})}
 {adding&&!locked&&<Panel><Field label="Item name" value={newItem} onChange={I}/><Action kind="primary" label="Add item" disabled={work.busy||!newItem.trim()} onPress={()=>work.run(async()=>{await client.inspection.addItem({roomId:room.id,name:newItem.trim(),quantity:1});I("");A(false);await refresh();})}/></Panel>}
 <Section title="Room overview"/><NavRow title={overview?"Hide room assessment":"Room condition & completion"} detail="Overall condition, cleanliness and observations" icon="clipboard-outline" onPress={()=>O(!overview)}/>
 {overview&&<Editor key={room.id} reportId={id} room={room} locked={locked} refresh={refresh} onSaved={saved} onNext={advanceRoom} nextLabel={nextRoomLabel}/>}
 {!locked&&<Action kind="secondary" icon="camera-outline" label="Take or upload room photographs" onPress={()=>router.push({pathname:"/capture",params:{reportId:id,roomId:room.id}})}/>}
 </>:<>
 <InspectionSummary data={d} locked={locked} isChecklist={isChecklist} done={done} total={total} continueInspection={()=>{const next=d.rooms.find(r=>!r.completed);if(next)openRoom(next.id);}} openDelivery={openDelivery} onOpenPdf={d.pdfUrl?()=>void Linking.openURL(d.pdfUrl!):undefined}/>
 {d.report.type==="mid_term"&&!locked&&<MidTermCover d={d} refresh={refresh}/>}
 {!locked&&<Panel><Action icon="sparkles-outline" label="Open Guru assistant" onPress={()=>router.push({pathname:"/(tabs)/guru",params:{reportId:id}})}/><Line muted>Choose a room for photo sorting or review this report.</Line></Panel>}
 <Section title={isChecklist?"Inspection checklist":"Rooms & contents"} action={!locked&&!isChecklist?<Action kind="quiet" icon="add" label={adding?"Cancel":"Add"} onPress={()=>A(!adding)}/>:undefined}/>
 {locked&&d.rooms.length>0?<RecordedRooms rooms={d.rooms} openRoom={openRoom}/>:d.rooms.map(r=><NavRow key={r.id} title={r.name} detail={r.items.length+" items · "+r.photoCount+" photos"} icon={r.completed?"checkmark-circle-outline":"home-outline"} onPress={()=>openRoom(r.id)}/>)}
 {adding&&!locked&&!isChecklist&&<Panel><Field label="Room name" value={newRoom} onChange={R}/><Action kind="primary" label="Add room" disabled={work.busy||!newRoom.trim()} onPress={()=>work.run(async()=>{await client.inspection.addRoom({reportId:id,name:newRoom.trim(),roomType:"custom",withTemplateItems:true});R("");A(false);await refresh();})}/></Panel>}
 <Section title="Property checks"/>
 {d.report.type==="mid_term"&&<NavRow title="Report cover & branding" detail="Front photograph, prepared by and logo" icon="image-outline" onPress={()=>router.push({pathname:"/report-details",params:{id}})}/>}
 <NavRow title="Inspection details" detail="Tenant presence, summary, meters, keys and alarms" icon="key-outline" onPress={()=>router.push({pathname:"/report-details",params:{id}})}/>
 <Section title="Evidence"/>
 {!locked&&d.report.status==="draft"&&<NavRow title="Work offline" detail="Download this draft before the visit. Photos and notes save on this phone." icon="cloud-offline-outline" onPress={openOffline}/>}
 {!locked&&<Action kind="secondary" icon="camera-outline" label="Take or upload report photographs" onPress={()=>router.push({pathname:"/capture",params:{reportId:id}})}/>}
 <NavRow title={evidence?"Hide evidence gallery":"Evidence gallery"} detail={photos.length+" photographs"} icon="images-outline" onPress={()=>E(!evidence)}/>
 {evidence&&<View style={{gap:10}}>{photos.map(p=><Panel key={p.id}><Image source={{uri:p.thumbUrl}} style={{width:"100%",height:180,borderRadius:6}} resizeMode="contain"/><Line muted>{p.caption??"Inspection evidence"}</Line>{!locked&&<Action kind="danger" label="Remove photograph" onPress={()=>confirm("Remove photograph?",()=>work.run(async()=>{await client.photos.remove({id:p.id});await refresh();}))}/>}</Panel>)}</View>}
 <Section title={locked?"Report options":"Review & delivery"}/>
 {!locked&&d.report.status==="draft"&&<Action kind="primary" icon="checkmark-circle-outline" label="Mark report completed" disabled={work.busy||!total||done!==total} onPress={()=>work.run(async()=>{await client.reports.complete({id});await refresh();})}/>}
 {!locked&&d.report.status==="draft"&&done!==total&&<Line muted>Complete every room before finalising the inspection.</Line>}
 {!locked&&<NavRow title={d.report.type==="mid_term"?"Preview, PDF & delivery":"Signatures, PDF & delivery"} detail={d.report.type==="mid_term"?"Tenant signature optional · preview and email":"Preview, collect signatures and issue report"} icon="document-text-outline" onPress={openDelivery}/>}
 {!locked&&d.pdfUrl&&<Action kind="secondary" icon="document-outline" label="Open existing PDF" onPress={()=>void Linking.openURL(d.pdfUrl!)}/>}
 <Action kind="quiet" icon="open-outline" label="Open on website" onPress={()=>void Linking.openURL("https://www.in360view.co.uk/view/"+encodeURIComponent(id))}/>
 {removal.isSuccess&&(removal.data.archived
  ?<Action kind="secondary" icon="arrow-undo-outline" label="Restore archived report" disabled={work.busy} onPress={()=>void work.run(async()=>{
    await client.reports.restoreArchived({id});await cache.invalidateQueries();
  })}/>
  :<Action kind="danger" icon="trash-outline" label={d.report.status==="draft"&&!locked?"Remove report":"Archive report"} disabled={work.busy} onPress={removeReport}/>)}

 </>}
 {(room||item)&&<><Section title="Evidence photographs"/><NavRow title={evidence?"Hide photographs":"View photographs"} detail={photos.length+(item?` / ${ITEM_PHOTO_LIMIT} photographs`:" photographs")} icon="images-outline" onPress={()=>E(!evidence)}/>{evidence&&photos.map(p=><Panel key={p.id}><Image source={{uri:p.thumbUrl}} style={{width:"100%",height:180,borderRadius:6}} resizeMode="contain"/><Line muted>{p.caption??"Inspection evidence"}</Line>{!locked&&<Action kind="danger" label="Remove photograph" onPress={()=>confirm("Remove photograph?",()=>work.run(async()=>{await client.photos.remove({id:p.id});await refresh();}))}/>}</Panel>)}</>}
 </>}</Screen>;
}
