import {useState} from "react";
import {Alert,Image,Linking,View,Text} from "react-native";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {client} from "@/lib/api";
import {Screen,Panel,Line,Action,QueryState,reportType,Section,NavRow,Progress,StatusChip} from "@/components/mobile-ui";
import {useColors} from "@/hooks/use-colors";
import {Field,Choices,useWork} from "@/components/editor-ui";
import {SwipeDelete} from "@/components/swipe-delete";
import {midTermSections,checklistRoomType} from "../../web/src/api/lib/mid-term";
const grades=["excellent","good","fair","poor","damaged","na"] as const;
const cleans=["clean","generally_clean","fair","poor","very_poor","na"] as const;
type Grade=typeof grades[number];type Clean=typeof cleans[number];
type Detail=Awaited<ReturnType<typeof client.reports.get>>;
type Room=Detail["rooms"][number];type Item=Room["items"][number];
const confirm=(title:string,fn:()=>void)=>Alert.alert(title,"This action cannot be undone.",[{text:"Cancel",style:"cancel"},{text:"Continue",style:"destructive",onPress:fn}]);
function Editor({room,item,reportId,refresh,locked,onSaved,onNext,nextLabel}:{room:Room;item?:Item;reportId:string;refresh:()=>Promise<unknown>;locked:boolean;onSaved:(roomPatch:Partial<Room>,itemPatches?:Array<{id:string}&Partial<Item>>)=>void;onNext:()=>void;nextLabel:string}){
 const source=item??room;const work=useWork();const router=useRouter();const [name,N]=useState(source.name);const [condition,C]=useState<Grade|null>(grades.find(v=>v===source.condition)??null);const [cleanliness,L]=useState<Clean|null>(cleans.find(v=>v===source.cleanliness)??null);const [notes,T]=useState(source.notes??"");const [description,D]=useState(item?.description??"");const [done,F]=useState(room.completed);const [qty,Q]=useState(String(item?.quantity??1));const [change,H]=useState<"unchanged"|"changed"|"damaged"|"missing"|"cleaning_required"|null>(item?.changeStatus as any??null);
 const save=(advance:boolean)=>work.run(async()=>{const values={id:source.id,name,condition,cleanliness,notes};if(item){const quantity=Number(qty);if(!Number.isInteger(quantity)||quantity<0||quantity>99)throw Error("Quantity must be 0–99.");const fields={...values,description,quantity,changeStatus:change};const saved=await client.inspection.updateItem(fields);onSaved({},[{...fields,...saved,id:item.id}]);}else{const fields={...values,completed:advance||done};const saved=await client.inspection.updateRoom(fields);onSaved({...fields,...saved});F(fields.completed);}if(advance)onNext();});
 if(locked)return <Panel><Line>{source.name}</Line><Line muted>{source.condition??"Not assessed"} · {source.cleanliness??"Not assessed"}</Line><Line>{item?.description??""} {source.notes??""}</Line></Panel>;
 return <Panel><Field label={item?"Item name":"Room name"} value={name} onChange={N}/><Section title="Condition"/><Choices values={grades} value={condition} onChange={C}/><Section title="Cleanliness"/><Choices values={cleans} value={cleanliness} onChange={L}/>{item&&<><Field label="Quantity" value={qty} onChange={Q}/><Field label="Description" value={description} onChange={D} multiline/><Line>Change since previous inspection (optional)</Line><Choices values={["unchanged","changed","damaged","missing","cleaning_required"] as const} value={change} onChange={H}/></>}<Field label="Observations" value={notes} onChange={T} multiline/><Action kind="quiet" icon="sparkles-outline" label="Smart Fill from ratings" onPress={()=>T(old=>{const generated=[condition&&condition!=="na"?"Condition recorded as "+condition+".":"",cleanliness&&cleanliness!=="na"?"Cleanliness recorded as "+cleanliness.replaceAll("_"," ")+".":""].filter(Boolean);return [old,...generated.filter(s=>!old.includes(String(s)))].filter(Boolean).join(" ");})}/>{!item&&<Action kind="secondary" icon={done?"checkmark-circle":"ellipse-outline"} label={done?"Room marked complete":"Mark room complete"} onPress={()=>F(!done)}/>}<Action kind="primary" icon="arrow-forward" label={work.busy?"Saving…":nextLabel} disabled={work.busy||!name.trim()} onPress={()=>void save(true)}/><Action kind="secondary" icon="checkmark" label="Save changes" disabled={work.busy||!name.trim()} onPress={()=>void save(false)}/><Action kind="secondary" icon="camera-outline" label="Take or upload photographs" onPress={()=>router.push({pathname:"/capture",params:{reportId,roomId:room.id,...(item?{itemId:item.id}:{})}})}/><Action kind="danger" label={item?"Remove item":"Remove room"} disabled={work.busy} onPress={()=>confirm("Remove "+source.name+"?",()=>work.run(async()=>{if(item)await client.inspection.removeItem({id:item.id});else await client.inspection.removeRoom({id:room.id});await refresh();}))}/>{work.error&&<Line>{work.error}</Line>}</Panel>;
}
function ChecklistEditor({room,locked,onSaved,onNext,nextLabel,onDirty}:{room:Room;locked:boolean;onSaved:(roomPatch:Partial<Room>,itemPatches?:Array<{id:string}&Partial<Item>>)=>void;onNext:()=>void;nextLabel:string;onDirty:(dirty:boolean)=>void}){
 const template=midTermSections.find(s=>s.name===room.name);
 const work=useWork();
 const [edits,setEdits]=useState<Record<string,{description?:string|null;notes?:string|null}>>({});
 const [complete,setComplete]=useState(room.completed);
 const changed=Object.keys(edits).length>0||complete!==room.completed;
 function patch(id:string,fields:{description?:string|null;notes?:string|null}){setEdits(prev=>({...prev,[id]:{...prev[id],...fields}}));onDirty(true);}
 const save=(advance:boolean)=>work.run(async()=>{const completed=advance||complete;const items=Object.entries(edits).map(([id,fields])=>({id,...fields}));await client.inspection.saveRoomBatch({roomId:room.id,room:{completed},items});onSaved({completed},items);setComplete(completed);setEdits({});onDirty(false);if(advance)onNext();});
 const assessed=room.items.filter(i=>{const options=template?.rows.find(r=>r.name===i.name)?.options??[];const v=edits[i.id]?.description===undefined?i.description:edits[i.id].description;return options.length?!!v&&options.includes(v):!!(edits[i.id]?.notes??i.notes)?.trim();}).length;
 return <>
 <Panel><Progress value={assessed} total={room.items.length}/><Line muted>Record only what was actually checked or observed. These options match the website's mid-term report.</Line></Panel>
 {room.items.map(original=>{const item={...original,...edits[original.id]};const options=template?.rows.find(row=>row.name===item.name)?.options??[];
 return <Panel key={item.id}><Text style={{fontSize:16,fontWeight:"600",color:"#171A26"}}>{item.name}</Text>
 {locked?<><Line>{item.description??"Not recorded"}</Line>{!!item.notes&&<Line muted>{item.notes}</Line>}</>:<>
 {!!options.length&&<Choices values={options} value={item.description&&options.includes(item.description)?item.description:null} onChange={v=>patch(item.id,{description:v})}/>}
 {item.description&&!options.includes(item.description)&&<Line muted>Existing entry: {item.description}</Line>}
 <Field label={options.length?"Observations (optional)":"Details / repairs needed"} value={item.notes??""} onChange={v=>patch(item.id,{notes:v})} multiline/>
 </>}</Panel>;})}
 {!locked&&<Panel><Action kind="secondary" icon={complete?"checkmark-circle":"ellipse-outline"} label={complete?"Section reviewed":"Mark section reviewed"} disabled={work.busy} onPress={()=>{setComplete(v=>!v);onDirty(true);}}/>
 <Action kind="primary" icon="arrow-forward" label={work.busy?"Saving…":nextLabel} disabled={work.busy} onPress={()=>void save(true)}/><Action kind="secondary" icon="checkmark" label="Save section" disabled={work.busy||!changed} onPress={()=>void save(false)}/>
 {work.error&&<Line>{work.error}</Line>}</Panel>}
 </>;
}
export default function Inspection(){
 const {id}=useLocalSearchParams<{id:string}>();const router=useRouter();const cache=useQueryClient();const work=useWork();const c=useColors();
 const q=useQuery({queryKey:["inspection",id],queryFn:()=>client.reports.get({id}),enabled:!!id});const d=q.data;
 const [selected,S]=useState<string|null>(null);const [itemId,J]=useState<string|null>(null);const [newRoom,R]=useState("");const [newItem,I]=useState("");const [adding,A]=useState(false);const [overview,O]=useState(false);const [evidence,E]=useState(false);const [checklistDirty,setChecklistDirty]=useState(false);
 const invalidateOther=()=>void cache.invalidateQueries({predicate:query=>query.queryKey[0]!=="inspection",refetchType:"none"});const refresh=async()=>{await q.refetch();invalidateOther();};const room=d?.rooms.find(r=>r.id===selected);const item=room?.items.find(i=>i.id===itemId);const locked=!!d?.report.lockedAt;const checklist=room?.roomType===checklistRoomType;const isChecklist=d?.rooms.some(r=>r.roomType===checklistRoomType)??false;const done=d?.rooms.filter(r=>r.completed).length??0;const total=d?.rooms.length??0;
 const photos=d?.photos.filter(p=>item?p.itemId===item.id:room?p.roomId===room.id:true)??[];
 const back=()=>{const go=()=>{setChecklistDirty(false);A(false);E(false);O(false);if(itemId)J(null);else if(selected)S(null);else router.back();};if(checklistDirty)Alert.alert("Unsaved section","Save this section before leaving, or discard your unsaved edits.",[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:go}]);else go();};
 const openRoom=(rid:string)=>{setChecklistDirty(false);S(rid);J(null);A(false);O(false);E(false);};
 const nextRoom=room&&d?d.rooms[d.rooms.findIndex(r=>r.id===room.id)+1]:undefined;
 const nextItem=item&&room?room.items[room.items.findIndex(i=>i.id===item.id)+1]:undefined;
 const advanceRoom=()=>{if(nextRoom)openRoom(nextRoom.id);else{setChecklistDirty(false);S(null);J(null);A(false);O(false);E(false);}};
 const advanceItem=()=>{J(nextItem?.id??null);E(false);O(!nextItem);};
 const saved=(roomPatch:Partial<Room>,itemPatches:Array<{id:string}&Partial<Item>>=[])=>{if(!room)return;const patches=new Map(itemPatches.map(p=>[p.id,p]));cache.setQueryData<Detail>(["inspection",id],old=>old?{...old,pdfUrl:null,rooms:old.rooms.map(r=>r.id!==room.id?r:{...r,...roomPatch,items:r.items.map(i=>({...i,...patches.get(i.id)}))})}:old);invalidateOther();};
 const nextRoomLabel=nextRoom?"Complete & next section":"Complete & review report";
 const nextItemLabel=nextItem?"Save & next item":"Save & review room";
 return <Screen key={item?.id??room?.id??"overview"} compact title={item?.name??room?.name??d?.property.addressLine1??"Inspection"} subtitle={d?room?`Section ${d.rooms.findIndex(r=>r.id===room.id)+1} of ${d.rooms.length}${item?` · Item ${room.items.findIndex(i=>i.id===item.id)+1} of ${room.items.length}`:""}`:reportType(d.report.type)+" · "+(d.report.reference??d.report.status):undefined}>
 <Action kind="quiet" icon="chevron-back" label={item?"Back to room":room?"All inspection sections":"Back to reports"} onPress={back}/>
 <QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>{work.error&&<Line>{work.error}</Line>}{room&&!item&&nextRoom&&<Line muted>Next section: {nextRoom.name}</Line>}
 {d&&<>{locked&&<Panel><Line>Signed report — read only</Line></Panel>}
 {room&&checklist?<><ChecklistEditor key={room.id} room={room} locked={locked} onSaved={saved} onNext={advanceRoom} nextLabel={nextRoomLabel} onDirty={setChecklistDirty}/>{!locked&&<Action kind="secondary" icon="camera-outline" label="Take or upload section photographs" disabled={checklistDirty} onPress={()=>router.push({pathname:"/capture",params:{reportId:id,roomId:room.id}})}/>}</>:item&&room?<><Section title="Item assessment"/><Editor key={item.id} reportId={id} room={room} item={item} locked={locked} refresh={refresh} onSaved={saved} onNext={advanceItem} nextLabel={nextItemLabel}/></>:room?<>
 <Panel><Progress value={room.items.filter(i=>i.condition&&i.cleanliness).length} total={room.items.length}/><Line muted>{room.completed?"Room marked complete":"Assess items, review the room and save its completion status."}</Line></Panel>
 <Section title="Room items" action={!locked?<Action kind="quiet" icon="add" label={adding?"Cancel":"Add"} onPress={()=>A(!adding)}/>:undefined}/>
 {!locked&&<Line muted>Swipe left on an item to reveal Delete.</Line>}
 {room.items.map(i=>{const count=d.photos.filter(p=>p.itemId===i.id).length;const row=<NavRow title={i.name} detail={([i.condition,i.cleanliness].filter(Boolean).map(v=>String(v).replaceAll("_"," ")).join(" · ")||"Not assessed")+" · "+count+" photos"} icon={i.condition&&i.cleanliness?"checkmark-circle-outline":"cube-outline"} onPress={()=>{J(i.id);E(false);}}/>;return locked?<View key={i.id}>{row}</View>:<SwipeDelete key={i.id} disabled={work.busy} onDelete={()=>Alert.alert("Delete "+i.name+"?","This removes the item and its attached photographs from the report.",[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>void work.run(async()=>{await client.inspection.removeItem({id:i.id});cache.setQueryData<Detail>(["inspection",id],old=>old?{...old,pdfUrl:null,photos:old.photos.filter(p=>p.itemId!==i.id),rooms:old.rooms.map(r=>r.id===room.id?{...r,photoCount:old.photos.filter(p=>p.roomId===r.id&&p.itemId!==i.id).length,items:r.items.filter(it=>it.id!==i.id)}:r)}:old);invalidateOther();})}])}>{row}</SwipeDelete>;})}
 {adding&&!locked&&<Panel><Field label="Item name" value={newItem} onChange={I}/><Action kind="primary" label="Add item" disabled={work.busy||!newItem.trim()} onPress={()=>work.run(async()=>{await client.inspection.addItem({roomId:room.id,name:newItem.trim(),quantity:1});I("");A(false);await refresh();})}/></Panel>}
 <Section title="Room overview"/><NavRow title={overview?"Hide room assessment":"Room condition & completion"} detail="Overall condition, cleanliness and observations" icon="clipboard-outline" onPress={()=>O(!overview)}/>
 {overview&&<Editor key={room.id} reportId={id} room={room} locked={locked} refresh={refresh} onSaved={saved} onNext={advanceRoom} nextLabel={nextRoomLabel}/>}
 {!locked&&<Action kind="secondary" icon="camera-outline" label="Take or upload room photographs" onPress={()=>router.push({pathname:"/capture",params:{reportId:id,roomId:room.id}})}/>}
 </>:<>
 <Panel><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:10}}><Text style={{flex:1,fontWeight:"700",fontSize:18,color:c.foreground}}>{d.property.addressLine1}</Text><StatusChip status={d.report.status}/></View><Line muted>{[d.property.city,d.property.postcode==="—"?null:d.property.postcode].filter(Boolean).join(" · ")}</Line><Line muted>{new Date(d.report.inspectionDate).toLocaleDateString("en-GB")} · {d.report.tenantPresent?"Tenant present":"Tenant not present"}</Line>{!!d.property.landlordName&&<Line muted>Landlord: {d.property.landlordName}</Line>}{!!d.property.tenantName&&<Line muted>Tenant: {d.property.tenantName}</Line>}<Section title={isChecklist?"Checklist progress":"Inspection progress"}/><Progress value={done} total={total}/>{d.report.status!=="draft"&&done!==total&&<Line muted>Report status and recorded section completion are separate. Some sections were not marked complete in the original report.</Line>}<Line muted>{d.photos.length} evidence photos</Line>{!locked&&done<total&&<Action kind="primary" icon="arrow-forward" label="Continue inspection" onPress={()=>{const next=d.rooms.find(r=>!r.completed);if(next)openRoom(next.id);}}/>}</Panel>
 <Section title={isChecklist?"01   Inspection checklist":"01   Rooms & contents"} action={!locked&&!isChecklist?<Action kind="quiet" icon="add" label={adding?"Cancel":"Add"} onPress={()=>A(!adding)}/>:undefined}/>
 {d.rooms.map(r=><NavRow key={r.id} title={r.name} detail={r.items.length+" items · "+r.photoCount+" photos"} icon={r.completed?"checkmark-circle-outline":"home-outline"} onPress={()=>openRoom(r.id)}/>)}
 {adding&&!locked&&!isChecklist&&<Panel><Field label="Room name" value={newRoom} onChange={R}/><Action kind="primary" label="Add room" disabled={work.busy||!newRoom.trim()} onPress={()=>work.run(async()=>{await client.inspection.addRoom({reportId:id,name:newRoom.trim(),roomType:"custom",withTemplateItems:true});R("");A(false);await refresh();})}/></Panel>}
 <Section title="02   Property checks"/>
 <NavRow title="Inspection details" detail="Tenant presence, summary, meters, keys and alarms" icon="key-outline" onPress={()=>router.push({pathname:"/report-details",params:{id}})}/>
 <Section title="03   Evidence"/>
 {!locked&&<Action kind="secondary" icon="camera-outline" label="Take or upload report photographs" onPress={()=>router.push({pathname:"/capture",params:{reportId:id}})}/>}
 <NavRow title={evidence?"Hide evidence gallery":"Evidence gallery"} detail={photos.length+" photographs"} icon="images-outline" onPress={()=>E(!evidence)}/>
 {evidence&&<View style={{gap:10}}>{photos.map(p=><Panel key={p.id}><Image source={{uri:p.thumbUrl}} style={{width:"100%",height:180,borderRadius:6}} resizeMode="contain"/><Line muted>{p.caption??"Inspection evidence"}</Line>{!locked&&<Action kind="danger" label="Remove photograph" onPress={()=>confirm("Remove photograph?",()=>work.run(async()=>{await client.photos.remove({id:p.id});await refresh();}))}/>}</Panel>)}</View>}
 <Section title="04   Review & delivery"/>
 {!locked&&d.report.status==="draft"&&<Action kind="primary" icon="checkmark-circle-outline" label="Mark report completed" disabled={work.busy||!total||done!==total} onPress={()=>work.run(async()=>{await client.reports.complete({id});await refresh();})}/>}
 {!locked&&d.report.status==="draft"&&done!==total&&<Line muted>Complete every room before finalising the inspection.</Line>}
 <NavRow title="Signatures, PDF & delivery" detail="Review, sign and send the report" icon="document-text-outline" onPress={()=>router.push({pathname:"/delivery",params:{id}})}/>
 {d.pdfUrl&&<Action kind="secondary" icon="document-outline" label="Open existing PDF" onPress={()=>void Linking.openURL(d.pdfUrl!)}/>}
 <Action kind="quiet" icon="open-outline" label="Open on website" onPress={()=>void Linking.openURL("https://www.in360view.co.uk/view/"+encodeURIComponent(id))}/>
 </>}
 {(room||item)&&<><Section title="Evidence photographs"/><NavRow title={evidence?"Hide photographs":"View photographs"} detail={photos.length+(item?" / 15 photographs":" photographs")} icon="images-outline" onPress={()=>E(!evidence)}/>{evidence&&photos.map(p=><Panel key={p.id}><Image source={{uri:p.thumbUrl}} style={{width:"100%",height:180,borderRadius:6}} resizeMode="contain"/><Line muted>{p.caption??"Inspection evidence"}</Line>{!locked&&<Action kind="danger" label="Remove photograph" onPress={()=>confirm("Remove photograph?",()=>work.run(async()=>{await client.photos.remove({id:p.id});await refresh();}))}/>}</Panel>)}</>}
 </>}</Screen>;
}
