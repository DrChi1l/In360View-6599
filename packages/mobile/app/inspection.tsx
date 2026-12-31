import {ObservationChecklist} from "@/components/observation-checklist";
import {OverallCompletion} from "@/components/overall-completion";
import {TenantReviewCountdown} from "@/components/tenant-review-countdown";
import {useNetworkState} from "expo-network";
import {useCallback,useEffect,useRef,useState,type ReactNode} from "react";
import {Alert,BackHandler,Keyboard,Linking,Modal,Platform,View,Text,Pressable,type ScrollView} from "react-native";
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context";
import {Ionicons} from "@expo/vector-icons";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {client} from "@/lib/api";
import {assertNoPendingOfflineReport} from "@/lib/offline";
import {omitInspectionPhotos} from "../../web/src/shared/inspection-photo-selection";
import {applyPhotoOrder,photoOrderGroups} from "../../web/src/shared/inspection-photo-order";
import {ITEM_PHOTO_LIMIT} from "../../web/src/api/lib/evidence-photo-limits";
import {Screen,Panel,Line,Action,QueryState,reportType,Section,NavRow,Progress,StatusChip} from "@/components/mobile-ui";
import {useColors} from "@/hooks/use-colors";
import {Field,Choices,useWork} from "@/components/editor-ui";
import {KeyboardScroll} from "@/components/keyboard-scroll";
import {FootAction,InspectionFooter,InspectionGallery,InspectionRatings,InspectionRows,type InspectionRow} from "@/components/inspection-layout";
import {moveInspectionRow,sameInspectionOrder,type DraftStructureChange} from "../../web/src/shared/inspection-structure";
import {InspectionItemNavigation} from "@/components/inspection-item-navigation";
import {inspectionItemNeighbours} from "@/lib/inspection-item-navigation";
import {MidTermCover} from "@/components/mid-term-cover";
import {appendGuruNote,guruNote,observationsForItem,tidyGuruNote} from "../../web/src/web/lib/guru";
import {midTermSections,checklistRoomType} from "../../web/src/api/lib/mid-term";
const grades=["excellent","good","fair","poor","damaged","na"] as const;
const cleans=["clean","generally_clean","fair","poor","very_poor","na"] as const;
type Grade=typeof grades[number];type Clean=typeof cleans[number];
const changes=["unchanged","changed","damaged","missing","cleaning_required"] as const;
type Change=typeof changes[number];
type Detail=Awaited<ReturnType<typeof client.reports.get>>;
type Room=Detail["rooms"][number];type Item=Room["items"][number];
function PhotoActions({reportId,roomId,itemId,count,disabled=false,beforeOpen,compact=false}:{reportId:string;roomId?:string;itemId?:string;count:number;disabled?:boolean;compact?:boolean;beforeOpen?:(next:()=>void)=>void}){
 const router=useRouter();const full=!!itemId&&count>=ITEM_PHOTO_LIMIT;
 const open=(source:"camera"|"library")=>{const next=()=>router.push({pathname:"/capture",params:{reportId,...(roomId?{roomId}:{}),...(itemId?{itemId}:{}),source}});if(beforeOpen)beforeOpen(next);else next();};
 const buttons=<View style={{flexDirection:"row",gap:8}}><FootAction icon="camera-outline" label="Take photos" kind="secondary" disabled={disabled||full} onPress={()=>open("camera")}/><FootAction kind="secondary" icon="images-outline" label="From library" disabled={disabled||full} onPress={()=>open("library")}/></View>;
 if(compact)return <>{buttons}{full&&<Line muted>Photo limit reached. Remove a photograph to make space.</Line>}</>;
 return <Panel><Section title={itemId?"Item photographs":"Evidence photographs"} detail={itemId?`${count} / ${ITEM_PHOTO_LIMIT} photos saved`:count+" photos saved"}/>{buttons}{full&&<Line muted>Photo limit reached. Remove a photograph to make space.</Line>}</Panel>;
}
function Editor({room,item,locked,onSaved,onNext,nextLabel,onPrevious,previousName,nextName,onDirty,frame,gallery,offline=false}:{room:Room;item?:Item;locked:boolean;onSaved:(roomPatch:Partial<Room>,itemPatches?:Array<{id:string}&Partial<Item>>)=>void;onNext:()=>void;nextLabel:string;onPrevious?:()=>void;previousName?:string;nextName?:string;onDirty?:(dirty:boolean)=>void;frame?:(content:ReactNode,footer?:ReactNode,topAction?:ReactNode)=>ReactNode;gallery?:(beforeOpen:(next:()=>void)=>void,disabled:boolean)=>ReactNode;offline?:boolean}){
 const source=item??room;const c=useColors();const work=useWork();
 const [name,N]=useState(source.name);
 const [condition,C]=useState<Grade|null>(grades.find(v=>v===source.condition)??null);
 const [cleanliness,L]=useState<Clean|null>(cleans.find(v=>v===source.cleanliness)??null);
 const [notes,T]=useState(source.notes??"");const [description,D]=useState(item?.description??"");const [done,F]=useState(room.completed);
 const [qty,Q]=useState(String(item?.quantity??1));const [change,H]=useState<Change|null>(item?.changeStatus as Change??null);
 const [details,setDetails]=useState(false);const [renameOpen,setRenameOpen]=useState(false);const [changeOpen,setChangeOpen]=useState(!!change);
 const [guruOpen,setGuruOpen]=useState(false);const [observed,setObserved]=useState<string[]>([]);
 const options=observationsForItem(name);const suggested=guruNote(condition,cleanliness,observed.filter(v=>options.includes(v)));const combined=appendGuruNote(notes,suggested);
 const priorSource=useRef(source);
 useEffect(()=>{
   const previous=priorSource.current;
   if(previous!==source){
    // Capture saves against this item and refreshes the query. Adopt external updates
    // only when this editor has not independently changed that field.
    if(condition===(previous.condition??null))C(grades.find(v=>v===source.condition)??null);
    if(cleanliness===(previous.cleanliness??null))L(cleans.find(v=>v===source.cleanliness)??null);
    if(notes===(previous.notes??""))T(source.notes??"");
    priorSource.current=source;
   }
 },[source,condition,cleanliness,notes]);
 const dirty=!locked&&(name!==source.name||condition!==(source.condition??null)||cleanliness!==(source.cleanliness??null)||notes!==(source.notes??"")||(!item?done!==room.completed:description!==(item.description??"")||qty!==String(item.quantity??1)||change!==(item.changeStatus??null)));
 useEffect(()=>{onDirty?.(dirty);},[dirty,onDirty]);
 const save=(advance:boolean,after?:()=>void)=>work.run(async()=>{
   Keyboard.dismiss();
   const values={id:source.id,name:name.trim(),condition,cleanliness,notes};
   if(!values.name)throw Error("Enter a name before saving.");
   if(item){
     if(!/^\d{1,2}$/.test(qty))throw Error("Quantity must be a whole number from 0 to 99.");
     const quantity=Number(qty),fields={...values,description,quantity,changeStatus:change};
     const saved=await client.inspection.updateItem(fields);
     N(values.name);Q(String(quantity));onSaved({},[{...fields,...saved,id:item.id}]);
   }else{
     if(advance&&!done)throw Error("Confirm you’ve inspected this room before continuing.");
     const fields={...values,completed:done};
     const saved=await client.inspection.updateRoom(fields);
     N(values.name);onSaved({...fields,...saved});F(fields.completed);
   }
   onDirty?.(false);
   if(advance)onNext();else after?.();
 });
 const beforeOpen=(next:()=>void)=>{if(!dirty)next();else void save(false,next);};
 const readonly=<><Panel><Line>{source.name}</Line><Line muted>{source.condition??"Not assessed"} · {source.cleanliness??"Not assessed"}</Line><Line>{item?.description??""} {source.notes??""}</Line></Panel>{gallery?.(next=>next(),false)}</>;
 if(locked)return frame?frame(readonly):readonly;
 const guru=<>{guruOpen&&<Panel><Line muted>Select only observations you personally verified. Guru will not infer defects or ratings from photos.</Line><ObservationChecklist options={options} selected={observed} onChange={setObserved}/><Line>{suggested||"Choose ratings or observations to generate a note."}</Line><Action label="Add suggested note" disabled={!suggested||combined===notes||combined.length>4000} onPress={()=>{T(combined);setObserved([]);setGuruOpen(false);}}/><Action kind="secondary" label="Tidy existing wording" disabled={!notes.trim()||tidyGuruNote(notes)===notes} onPress={()=>T(tidyGuruNote(notes))}/></Panel>}</>;
 const warning=work.error||"";
 const blocked=work.busy||offline||!name.trim();
 if(item){
   const content=<View pointerEvents={work.busy?"none":"auto"} style={{gap:8}}>
    <>{renameOpen&&<Panel><Field label="Rename item" value={name} onChange={N}/><Action label="Save new name" disabled={work.busy||offline||!name.trim()||name.trim().length>160} onPress={()=>void save(false,()=>setRenameOpen(false))}/><Action kind="secondary" label="Cancel rename" onPress={()=>{N(source.name);setRenameOpen(false);}}/></Panel>}</><Section title="Assessment" action={<Action kind="quiet" label={details?"Hide item details":`Quantity · ${qty}`} onPress={()=>setDetails(v=>!v)}/>}/>
    <Panel>{details&&<><Field label="Item name" value={name} onChange={N}/><Field label="Quantity" value={qty} onChange={Q}/></>}
     <InspectionRatings label="Condition" values={grades} value={condition} onChange={C}/>
     <InspectionRatings label="Cleanliness" values={cleans} value={cleanliness} onChange={L}/>
     <Field label="Description" value={description} onChange={D} multiline/>
    </Panel>
    {gallery?.(beforeOpen,work.busy||offline)}
    <Section title="Observations" action={<Action kind="quiet" icon="sparkles-outline" label="Guru Smart Fill" onPress={()=>setGuruOpen(v=>!v)}/>}/>
    <Field label="Inspection observations" value={notes} onChange={T} multiline/>{guru}
    <NavRow title="Change since previous inspection" detail={change?change.replaceAll("_"," "):"Optional"} icon={changeOpen?"chevron-up":"chevron-down"} onPress={()=>setChangeOpen(v=>!v)}/>
    {changeOpen&&<Choices values={changes} value={change} onChange={H}/>}
   </View>;
   const footer=<InspectionItemNavigation previousName={previousName} nextName={nextName} roomName={room.name} disabled={blocked} busy={work.busy} note={warning||undefined} onSave={()=>void save(false)} onPrevious={()=>{if(onPrevious)void save(false,onPrevious);}} onNext={()=>void save(true)}/>;
   return frame?frame(content,footer,<Action kind="quiet" icon="pencil-outline" label="Rename" disabled={blocked} onPress={()=>setRenameOpen(v=>!v)}/>):<>{content}{footer}</>;
 }
 return <Panel><Field label="Room name" value={name} onChange={N}/><InspectionRatings label="Condition" values={grades} value={condition} onChange={C}/><InspectionRatings label="Cleanliness" values={cleans} value={cleanliness} onChange={L}/>
  <Field label="Observations" value={notes} onChange={T} multiline clearable/>
  <Action kind="quiet" icon="sparkles-outline" label="Guru Smart Fill" onPress={()=>setGuruOpen(v=>!v)}/>{guru}
  <Action kind="secondary" icon={done?"checkmark-circle":"ellipse-outline"} label={done?"Room marked complete":"I’ve inspected this room"} onPress={()=>F(!done)}/>
  <Action kind="primary" icon="arrow-forward" label={work.busy?"Saving…":nextLabel} disabled={blocked||!done} onPress={()=>void save(true)}/>
  <Action kind="secondary" icon="checkmark" label="Save room changes" disabled={blocked} onPress={()=>void save(false)}/>
  {warning&&<Line>{warning}</Line>}
 </Panel>;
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
function InspectionSummary({data,locked,isChecklist,done,total,openDelivery,onOpenPdf}:{data:Detail;locked:boolean;isChecklist:boolean;done:number;total:number;openDelivery:()=>void;onOpenPdf?:()=>void}){
 const c=useColors();
 const reviewDeadline=useQuery({queryKey:["mobile-tenant-deadline",data.report.id],queryFn:()=>client.tenantReport.deadlineStatus({reportId:data.report.id}),enabled:data.report.status!=="draft"&&(data.report.type==="check_in"||data.report.type==="check_out"),staleTime:0,refetchInterval:q=>q.state.data?.status==="open"?30_000:false});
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
  {reviewDeadline.data&&<TenantReviewCountdown {...reviewDeadline.data}/>}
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

type LayoutOrder={scope:string;before:string[];ordered:string[]};
type RowMenu={id:string;name:string;kind:"room"|"item";phase:"menu"|"rename"|"clone"|"delete"};
const isAssessed=(item:Item)=>!!item.condition&&!!item.cleanliness;

export default function Inspection(){
 const {id,roomId:initialRoom,itemId:initialItem,from}=useLocalSearchParams<{id:string;roomId?:string;itemId?:string;from?:string}>();
 const router=useRouter(),cache=useQueryClient(),work=useWork(),c=useColors(),menuWork=useWork();
 const network=useNetworkState(),offline=network.isConnected===false||network.isInternetReachable===false;
 const q=useQuery({queryKey:["inspection",id],queryFn:()=>client.reports.get({id}),enabled:!!id});const [pendingPhotoRemoval,setPendingPhotoRemoval]=useState<ReadonlySet<string>>(new Set());
 const d=q.data&&omitInspectionPhotos(q.data,pendingPhotoRemoval);
 const [selected,S]=useState<string|null>(typeof initialRoom==="string"?initialRoom:null);
 const [itemId,J]=useState<string|null>(typeof initialItem==="string"?initialItem:null);
 const [newRoom,R]=useState("");const [newItem,I]=useState("");const [adding,A]=useState(false);
 const [overview,O]=useState(false);const [evidence,E]=useState(false);const [checklistDirty,setChecklistDirty]=useState(false);
 const [order,setOrder]=useState<LayoutOrder|null>(null);const [dragging,setDragging]=useState(false);
 const [menu,setMenu]=useState<RowMenu|null>(null);const [name,setName]=useState("");
 const [notice,setNotice]=useState("");const dirty=useRef(false);
 const setEditorDirty=useCallback((value:boolean)=>{dirty.current=value;},[]);
 const scroll=useRef<ScrollView>(null),measure=useRef({offset:0,viewport:0,content:0});
 const invalidateOther=()=>void cache.invalidateQueries({predicate:query=>query.queryKey[0]!=="inspection",refetchType:"none"});
 const refresh=async()=>{await q.refetch();invalidateOther();};
 const room=d?.rooms.find(r=>r.id===selected);const item=room?.items.find(i=>i.id===itemId);
 const locked=!!d?.report.lockedAt;
 const checklist=room?.roomType===checklistRoomType;
 const isChecklist=d?.rooms.some(r=>r.roomType===checklistRoomType)??false;
 const done=d?.rooms.filter(r=>r.completed).length??0,total=d?.rooms.length??0;
 const scope=room?.id??id;
 const staged=order?.scope===scope?order:null;
 const removal=useQuery({queryKey:["report-removal",id],queryFn:()=>client.reports.removalStatus({id}),enabled:!!d&&!offline});
 const changeStructure=!!d&&d.report.status==="draft"&&!locked&&!offline&&!isChecklist&&!d.signatures.length&&!d.tenantReviewStatus&&!removal.data?.archived&&!q.isRefetchError;
 const photos=d?.photos.filter(p=>item?p.itemId===item.id:room?p.roomId===room.id:true)??[];
 const base=d?(room?.items??d.rooms):[];
 const rowsById=new Map<string,Room|Item>(base.map(row=>[row.id,row]));
 const ids=staged?.ordered??base.map(row=>row.id);
 const pending=!!staged&&!sameInspectionOrder(staged.before,staged.ordered);
 const reset=()=>{dirty.current=false;setChecklistDirty(false);A(false);E(false);O(false);setOrder(null);setDragging(false);setNotice("");measure.current.offset=0;};
 const back=()=>{
  if(dragging||work.busy||menuWork.busy)return;
  const go=()=>{reset();if(itemId)J(null);else if(selected)S(null);else if(router.canGoBack())router.back();else if(d?.report.propertyId)router.replace({pathname:"/property",params:{id:d.report.propertyId}});else router.replace("/(tabs)/explore");};
  if(pending||dirty.current||checklistDirty)Alert.alert("Unsaved changes","Save first, or discard your unsaved changes.",[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:go}]);else go();
 };
 useEffect(()=>{
  if(Platform.OS!=="android"||!(selected||pending))return;
  const sub=BackHandler.addEventListener("hardwareBackPress",()=>{back();return true;});
  return()=>sub.remove();
 });
 const openGuru=()=>{if(room&&!locked)router.push({pathname:"/capture",params:{reportId:id,roomId:room.id,guru:"1",source:"review"}});};
 const openRoom=(rid:string)=>{reset();S(rid);J(null);};
 const openItem=(iid:string)=>{reset();J(iid);};
 const nextRoom=room&&d?d.rooms[d.rooms.findIndex(r=>r.id===room.id)+1]:undefined;
 const {previous:previousItem,next:nextItem}=inspectionItemNeighbours(room?.items??[],item?.id??"");
 const advanceRoom=()=>{if(nextRoom)openRoom(nextRoom.id);else{reset();S(null);J(null);}};
 const advanceItem=()=>{reset();J(nextItem?.id??null);O(!nextItem);};
 const previousItemAction=()=>{if(previousItem)openItem(previousItem.id);};
 const saved=(roomPatch:Partial<Room>,itemPatches:Array<{id:string}&Partial<Item>>=[])=>{if(!room)return;const patches=new Map(itemPatches.map(p=>[p.id,p]));cache.setQueryData<Detail>(["inspection",id],old=>old?{...old,pdfUrl:null,rooms:old.rooms.map(r=>r.id!==room.id?r:{...r,...roomPatch,items:r.items.map(i=>({...i,...patches.get(i.id)}))})}:old);invalidateOther();};
 // Preserve the standard mid-term checklist's existing question lifecycle.
 const deleteItem=(target:Item,after?:()=>void)=>{if(!room||locked||work.busy)return;Keyboard.dismiss();Alert.alert("Delete "+target.name+"?","This removes the item and its attached photographs from the report.",[{text:"Cancel",style:"cancel"},{text:"Delete",style:"destructive",onPress:()=>void work.run(async()=>{await client.inspection.removeItem({id:target.id});await refresh();after?.();})}]);};
 const deleteSection=()=>{if(!room||locked||work.busy)return;if(total<=1){Alert.alert("Keep at least one section","An inspection needs at least one section.");return;}Keyboard.dismiss();const target=room;Alert.alert("Remove "+target.name+"?","All points, photographs and unsaved edits in this section will be removed. This cannot be undone.",[{text:"Cancel",style:"cancel"},{text:"Remove section",style:"destructive",onPress:()=>void work.run(async()=>{await client.inspection.removeRoom({id:target.id});await refresh();reset();S(null);J(null);})}]);};
 const protectOffline=async()=>{
  const account=await client.account.me();if(!account)throw Error("Sign in again before deleting.");
  await assertNoPendingOfflineReport(account.id,id);
 };
 const removeReport=()=>{
  if(!d||work.busy||pending)return;
  const ref=d.report.reference??reportType(d.report.type);
  const keep=d.report.status!=="draft"||locked||d.signatures.length>0;
  Alert.alert(keep?"Archive "+ref+"?":"Remove "+ref+" from this property?",
   keep?"The report leaves active lists, but the signed or completed record and existing shared copies stay intact."
     :"An unshared draft is permanently deleted. A report used as evidence is archived instead. The property and other reports stay in place.",
   [{text:"Cancel",style:"cancel"},{text:keep?"Archive report":"Remove report",style:"destructive",onPress:()=>void work.run(async()=>{
    if(!keep)await protectOffline();
    const result=await client.reports.removeFromMobile({id});
    await cache.invalidateQueries({predicate:query=>query.queryKey[0]!=="inspection",refetchType:"active"});
    cache.removeQueries({queryKey:["inspection",id],exact:true});
    router.replace({pathname:"/property",params:{id:d.report.propertyId}});
    Alert.alert(result.mode==="archived"?"Report archived":"Report deleted",result.mode==="archived"?"You can restore it from Archived reports on this property.":undefined);
   })}]);
 };
 const openOffline=()=>router.push({pathname:"/offline",params:{reportId:id,openSaved:"1",...(room?{roomId:room.id}:{}),...(item?{itemId:item.id}:{})}});
 const openDelivery=()=>router.push({pathname:"/delivery",params:{id}});
 const preview=()=>void work.run(async()=>{
   if(!d)return;
   if(d.tenantReviewStatus){openDelivery();return;}
   const result=await client.documents.generate({reportId:id});
   await Linking.openURL(result.url);
 });
 const nextRoomLabel=nextRoom?(checklist?"Complete & next section":"Complete & next room"):"Complete & review report";
 const nextItemLabel=nextItem?"Save & next item":"Save & review room";
 const openMenu=(rid:string)=>{
   const row=rowsById.get(rid);
   if(!changeStructure||!row||pending||work.busy||dirty.current)return;
   setMenu({id:row.id,name:row.name,kind:room?"item":"room",phase:"menu"});setName(row.name);setNotice("");
 };
 const closeMenu=()=>{if(!menuWork.busy)setMenu(null);};
 const commitMenu=(change:DraftStructureChange)=>void menuWork.run(async()=>{
   if(!menu||!changeStructure||pending)return;
   if(change.action==="delete")await protectOffline();
   await client.inspection.editStructure({reportId:id,roomId:room?.id,change});
   setMenu(null);setNotice(change.action==="rename"?"Name updated.":change.action==="clone"?"Clone added at the end of the list.":"Removed from the draft.");
   await refresh();
 });
 const move=(from:number,to:number)=>{
   if(from===to||!changeStructure||work.busy||dirty.current||adding)return;
   const before=staged?.before??base.map(r=>r.id);
   const ordered=moveInspectionRow(ids,from,to);
   setOrder(sameInspectionOrder(before,ordered)?null:{scope,before,ordered});setNotice("");
 };
 const commitOrder=()=>void work.run(async()=>{
   if(!staged||!pending||!changeStructure)return;
   await client.inspection.editStructure({reportId:id,roomId:room?.id,change:{action:"reorder",before:staged.before,ordered:staged.ordered}});
   await refresh();setOrder(null);setNotice("Order saved.");
 });
 const removePhoto=locked||offline||d?.report.status!=="draft"||d.signatures.length>0||d.tenantReviewStatus||removal.data?.archived?undefined:(photoIds:string[])=>void work.run(async()=>{
   const removing=new Set(photoIds);
   setPendingPhotoRemoval(removing);
   try{
     await client.inspection.removeDraftPhotographs({reportId:id,ids:photoIds});
     const queryKey=["inspection",id];
     await cache.cancelQueries({queryKey,exact:true});
     cache.setQueryData<Detail>(queryKey,old=>old&&omitInspectionPhotos(old,removing));
     invalidateOther();
   }catch(error){
     // A dropped response may happen after the server committed. Reconcile on the
     // next normal fetch, but never leave failed removals silently hidden.
     void cache.invalidateQueries({queryKey:["inspection",id],exact:true,refetchType:"none"});
     throw error;
   }finally{
     setPendingPhotoRemoval(new Set());
   }
 });
 const listPhotos=photos.filter(p=>!room||item||!p.itemId);
 // Online evidence order is separate from room/item order and never transfers attachments.
 const reorderPhotoOrder=removePhoto&&!q.isRefetchError&&!pending?async(before:string[],ordered:string[])=>{
  try{
   await client.inspection.reorderDraftPhotographs({reportId:id,before,ordered});
   await cache.cancelQueries({queryKey:["inspection",id],exact:true});
   cache.setQueryData<Detail>(["inspection",id],old=>old&&({...old,photos:applyPhotoOrder(old.photos,ordered)}));
   invalidateOther();
   void q.refetch();
  }catch(error){void q.refetch();throw error;}
 }:undefined;
 const reorderGroups=(list:Detail["photos"])=>photoOrderGroups(list).map(group=>{
   const photo=group.photos[0]!;
   const matchingRoom=d?.rooms.find(r=>r.id===photo.roomId||photo.itemId&&r.items.some(i=>i.id===photo.itemId));
   const matchingItem=matchingRoom?.items.find(i=>i.id===photo.itemId);
   return {...group,label:matchingItem?matchingRoom!.name+" · "+matchingItem.name:photo.meterId?"Meter readings":photo.keyId?"Keys":photo.alarmId?"Alarms":matchingRoom?matchingRoom.name+" · Overview":"Report overview"};
 });
 const photoActions=(beforeOpen?:(next:()=>void)=>void,disabled=false)=><PhotoActions compact reportId={id} roomId={room?.id} itemId={item?.id} count={listPhotos.length} disabled={disabled||offline||pending||work.busy} beforeOpen={beforeOpen}/>;
 const offlineBanner=offline?<Panel><Line>No internet connection. Unsaved online edits won’t move to the offline copy.</Line>{id&&<Action kind="secondary" icon="cloud-offline-outline" label="Open offline copy" disabled={checklistDirty||pending||dirty.current} onPress={()=>{if(dirty.current){Alert.alert("Unsaved changes","Save your edits before opening the offline copy.");return;}openOffline();}}/>}</Panel>:null;
 const baseCaption=room?item?`${room.name} · Item ${room.items.findIndex(i=>i.id===item.id)+1} of ${room.items.length}`:`${checklist?"Section":"Room"} ${d!.rooms.findIndex(r=>r.id===room.id)+1} of ${total} · ${room.photoCount} photos`:d?reportType(d.report.type)+" · "+(d.report.reference??d.report.status):undefined;
 if(d&&item&&room&&!checklist){
  return <Editor key={item.id} room={room} item={item} locked={locked} onSaved={saved} onNext={advanceItem} nextLabel={nextItemLabel} onPrevious={previousItem?previousItemAction:undefined} previousName={previousItem?.name} nextName={nextItem?.name} onDirty={setEditorDirty} offline={offline}
   frame={(content,footer,topAction)=><Screen compact title={item.name} subtitle={baseCaption} footer={footer} topAction={topAction}><Action kind="quiet" icon="chevron-back" label="Back to room" onPress={back}/>{offlineBanner}{work.error&&<Line>{work.error}</Line>}{content}</Screen>}
   gallery={(beforeOpen,disabled)=><InspectionGallery inline photos={listPhotos} onReorder={reorderPhotoOrder} reorderGroups={reorderGroups(listPhotos)} limit={ITEM_PHOTO_LIMIT} onDelete={removePhoto} deleting={work.busy} actions={!locked?<>{photoActions(beforeOpen,disabled)}<Action kind="quiet" icon="sparkles-outline" label="Guru · Sort room photos" disabled={disabled} onPress={()=>beforeOpen(openGuru)}/></>:undefined}/>}/>;
 }
 const roomRows:InspectionRow[]=room?[]:ids.flatMap(id=>{
  const r=rowsById.get(id) as Room|undefined;if(!r)return [];
  const assessed=r.items.filter(isAssessed).length;
  return [{id:r.id,name:r.name,detail:r.completed||!assessed?`${r.items.length} items · ${r.photoCount} photos`:`${assessed} of ${r.items.length} items assessed · ${r.photoCount} photos`,status:locked?"":r.completed?"Complete":assessed||r.photoCount?"In progress":"To do",tone:r.completed?"complete":assessed||r.photoCount?"started":"neutral"}];
 });
 // For a room, show readable ratings instead of colour dots alone.
 const itemRows:InspectionRow[]=room?ids.flatMap(id=>{
  const i=rowsById.get(id) as Item|undefined;if(!i)return [];
  const count=d?.photos.filter(p=>p.itemId===i.id).length??0;
  const assessed=isAssessed(i);
  const detail=`${count} ${count===1?"photo":"photos"}`;
  return [{id:i.id,name:i.name,detail,condition:i.condition,cleanliness:i.cleanliness,status:locked?"":assessed?"Assessed":i.condition||i.cleanliness||count?"In progress":"To do",tone:assessed?"complete":i.condition||i.cleanliness||count?"started":"neutral"}];
 }):[];
 const rows=room?itemRows:roomRows;
 const nextInspection=()=>{const first=d?.rooms.find(r=>!r.completed);if(first)openRoom(first.id);else openDelivery();};
 const reviewRoom=()=>{O(true);requestAnimationFrame(()=>scroll.current?.scrollTo({y:0,animated:true}));};
 const footer=!d||checklist||locked?undefined:pending?<InspectionFooter note={work.error||"Only the order changes. Photos and notes stay attached."}>
   <FootAction kind="secondary" label="Cancel" disabled={work.busy} onPress={()=>{setOrder(null);if(work.error)void refresh();}}/><FootAction label={work.busy?"Saving…":"Save order"} disabled={work.busy||!changeStructure} icon="checkmark-outline" onPress={commitOrder}/>
  </InspectionFooter>:room?overview?undefined:<InspectionFooter note={room.completed?"Room marked complete.":"Review the room before marking it complete."}>
   <FootAction kind="secondary" label="Overview" disabled={dragging} icon="chevron-back" onPress={back}/><FootAction label="Review room" icon="arrow-forward" disabled={dragging} onPress={reviewRoom}/>
  </InspectionFooter>:<InspectionFooter><FootAction kind="secondary" label="Preview PDF" icon="document-outline" disabled={work.busy||offline||dragging} onPress={preview}/><FootAction label={done<total?"Continue inspection":"Review report"} disabled={dragging||work.busy} icon="arrow-forward" onPress={nextInspection}/></InspectionFooter>;
 const list=<InspectionRows rows={rows} kind={room?"item":"room"} editable={changeStructure&&!overview} busy={work.busy||menuWork.busy||adding} onOpen={rid=>{if(pending){Alert.alert("Save the order first","Save or cancel the new order before opening a row.");return;}if(room)openItem(rid);else openRoom(rid);}} onMenu={rid=>{if(pending)Alert.alert("Save the order first","Save or cancel the new order before opening the row menu.");else openMenu(rid);}} onMove={move} onDragging={setDragging} scroll={scroll} measure={measure}/>;
 const canAdd=!locked&&!offline&&!pending&&!dragging;
 return <Screen key={room?.id??"overview"} compact title={room?.name??d?.property.addressLine1??"Inspection"} subtitle={baseCaption} footer={footer} scrollViewRef={scroll} scrollEnabled={!dragging} onScroll={e=>{measure.current.offset=e.nativeEvent.contentOffset.y;}} onContentSizeChange={(_w,h)=>{measure.current.content=h;}} onScrollLayout={e=>{measure.current.viewport=e.nativeEvent.layout.height;}}>
  <Action kind="quiet" icon="chevron-back" label={room?"Inspection overview":from==="property"?"Back to property":"Back"} onPress={back}/>
  {offlineBanner}
  <QueryState loading={q.isPending&&!offline} error={q.isError&&!offline} retry={()=>void q.refetch()}/>
  {!!notice&&<Text accessibilityLiveRegion="polite" style={{color:c.primary,fontSize:12}}>{notice}</Text>}
  {work.error&&!pending&&<Line>{work.error}</Line>}
  {d&&<>
   {room&&checklist?<>{!locked&&<Action icon="sparkles-outline" label="Guru · Sort section photos" disabled={checklistDirty||offline} onPress={openGuru}/>}<ChecklistEditor key={room.id} room={room} locked={locked} onSaved={saved} onNext={advanceRoom} nextLabel={nextRoomLabel} onDirty={setChecklistDirty} reportId={id} photos={d.photos} onDelete={deleteItem} deleting={work.busy} onRemoveSection={deleteSection}/>{!locked&&<PhotoActions reportId={id} roomId={room.id} count={photos.length} disabled={checklistDirty||offline}/>}</>:room?<>
    {overview?<><Section title="Review room"/><Editor key={room.id} room={room} locked={locked} onSaved={saved} onNext={advanceRoom} nextLabel={nextRoomLabel} onDirty={setEditorDirty} offline={offline}/>
     <Action kind="quiet" label="Back to room items" onPress={()=>{if(dirty.current){Alert.alert("Unsaved room edits","Save the room first, or discard the unsaved edits.",[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:()=>{dirty.current=false;O(false);}}]);}else O(false);}}/></>:<>
    {!locked&&<Panel><Line>Items assessed</Line><Progress value={room.items.filter(isAssessed).length} total={room.items.length}/></Panel>}
    <Section title="Room items" action={canAdd?<Action kind="quiet" icon="add" label={adding?"Cancel":"Add item"} onPress={()=>A(!adding)}/>:undefined}/>
    {list}
    {adding&&canAdd&&<Panel><Field label="Item name" value={newItem} onChange={I}/><Action label="Add item" disabled={work.busy||!newItem.trim()} onPress={()=>void work.run(async()=>{await client.inspection.addItem({roomId:room.id,name:newItem.trim(),quantity:1});I("");A(false);await refresh();})}/></Panel>}
    {!pending&&<><Section title="Room tools"/>
     {!locked&&<NavRow title="Room notes & assessment" detail="Overall condition, cleanliness and observations" icon="clipboard-outline" onPress={reviewRoom}/>}
     <NavRow title={evidence?"Hide room photographs":"Room photographs"} detail={`${listPhotos.length} overview photos`} icon="images-outline" onPress={()=>E(!evidence)}/>
     {evidence&&<InspectionGallery inline photos={listPhotos} onReorder={reorderPhotoOrder} reorderGroups={reorderGroups(listPhotos)} onDelete={removePhoto} deleting={work.busy} actions={!locked?photoActions():undefined}/>}
     {!locked&&<><NavRow title="Guru photo sorting" detail="Review suggestions before saving" icon="sparkles-outline" onPress={openGuru}/>
      <NavRow title="Work offline" detail="Open this room in the offline workspace" icon="cloud-offline-outline" onPress={openOffline}/></>}
    </>}
    </>}
   </>:<>
    <InspectionSummary data={d} locked={locked} isChecklist={isChecklist} done={done} total={total} openDelivery={openDelivery} onOpenPdf={d.pdfUrl?()=>void Linking.openURL(d.pdfUrl!):undefined}/>
    <Section title={isChecklist?"Inspection checklist":"Rooms & spaces"} action={canAdd&&!isChecklist?<Action kind="quiet" icon="add" label={adding?"Cancel":"Add room"} onPress={()=>A(!adding)}/>:undefined}/>
    {locked&&d.rooms.length>0?<RecordedRooms rooms={d.rooms} openRoom={openRoom}/>:list}
    {adding&&canAdd&&!isChecklist&&<Panel><Field label="Room name" value={newRoom} onChange={R}/><Action label="Add room" disabled={work.busy||!newRoom.trim()} onPress={()=>void work.run(async()=>{await client.inspection.addRoom({reportId:id,name:newRoom.trim(),roomType:"custom",withTemplateItems:true});R("");A(false);await refresh();})}/></Panel>}
    {!pending&&<>
     <Section title="Report checklist"/>
     {d.report.type==="mid_term"&&!locked?<MidTermCover d={d} refresh={refresh}/>:<NavRow title="Property & cover photograph" detail={d.frontPhoto?"Cover photograph saved":"View the property or add a cover photograph"} icon="image-outline" onPress={()=>router.push({pathname:"/property",params:{id:d.report.propertyId}})}/>}
     <NavRow title="Inspection details" detail="Tenant presence, notes, meters, keys and alarms" icon="clipboard-outline" onPress={()=>router.push({pathname:"/report-details",params:{id}})}/>
     {!locked&&<NavRow title="Signatures & delivery" detail="Preview, collect signatures and issue the report" icon="document-text-outline" onPress={openDelivery}/>}
     {!locked&&d.report.status==="draft"&&<NavRow title="Work offline" detail="Download this draft and save notes and photos on the phone" icon="cloud-offline-outline" onPress={openOffline}/>}
     <NavRow title={evidence?"Hide evidence gallery":"Evidence gallery"} detail={`${photos.length} photographs`} icon="images-outline" onPress={()=>E(!evidence)}/>
     {evidence&&<InspectionGallery inline photos={photos} onReorder={reorderPhotoOrder} reorderGroups={reorderGroups(photos)} onDelete={removePhoto} deleting={work.busy} actions={!locked?photoActions():undefined}/>}
     {!locked&&!evidence&&photoActions()}
     {!locked&&<NavRow title="Guru assistant" detail="Get help with this report" icon="sparkles-outline" onPress={()=>router.push({pathname:"/(tabs)/guru",params:{reportId:id}})}/>}
     {!locked&&d.report.status==="draft"&&<><OverallCompletion key={id+String(d.report.updatedAt)+JSON.stringify(d.rooms.map(r=>[r.id,r.condition,r.cleanliness]))} report={d.report} rooms={d.rooms} disabled={offline||!total||done!==total} pending={work.busy} onConfirm={ratings=>void work.run(async()=>{await client.reports.complete({id,...ratings});await refresh();})}/>{done!==total&&<Line muted>Complete every room before finalising the inspection.</Line>}</>}
     <Action kind="quiet" icon="open-outline" label="Open on website" onPress={()=>void Linking.openURL("https://www.in360view.co.uk/view/"+encodeURIComponent(id))}/>
     {removal.isSuccess&&(removal.data.archived
        ?<Action kind="secondary" icon="arrow-undo-outline" label="Restore archived report" disabled={work.busy||offline} onPress={()=>void work.run(async()=>{await client.reports.restoreArchived({id});await cache.invalidateQueries();})}/>
        :<Action kind="danger" icon="trash-outline" label={d.report.status==="draft"&&!locked?"Remove report":"Archive report"} disabled={work.busy||offline} onPress={removeReport}/>)}
    </>}
   </>}
   {room&&checklist&&(!!photos.length||pendingPhotoRemoval.size>0)&&<InspectionGallery inline photos={photos} onReorder={reorderPhotoOrder} reorderGroups={reorderGroups(photos)} onDelete={removePhoto} deleting={work.busy}/>}
  </>}
  <Modal visible={!!menu} animationType="fade" transparent onRequestClose={closeMenu}>
   <SafeAreaProvider>
   <SafeAreaView edges={["top","right","bottom","left"]} style={{flex:1,backgroundColor:"#0008",padding:18}}>
    <KeyboardScroll contentContainerStyle={{flexGrow:1,justifyContent:"center"}}>
    {menu&&<View accessibilityViewIsModal style={{backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:14,padding:14,gap:7}}>
     <Section title={menu.name} detail={menu.kind==="room"?"Room menu":"Item menu"}/>
     {menu.phase==="menu"?<>
      <Action kind="quiet" icon="pencil-outline" label="Rename" onPress={()=>setMenu({...menu,phase:"rename"})}/>
      <Action kind="quiet" icon="copy-outline" label="Clone" onPress={()=>setMenu({...menu,phase:"clone"})}/>
      <Action kind="danger" icon="trash-outline" label="Delete" disabled={menu.kind==="room"&&total<=1} onPress={()=>setMenu({...menu,phase:"delete"})}/>
      {menu.kind==="room"&&total<=1&&<Line muted>Keep at least one room in an inspection.</Line>}
     </>:menu.phase==="rename"?<>
      <Field label={menu.kind==="room"?"Room name":"Item name"} value={name} onChange={setName}/>
      <Action label="Save name" disabled={menuWork.busy||!name.trim()||name.trim().length>(menu.kind==="room"?120:160)} onPress={()=>{Keyboard.dismiss();commitMenu({action:"rename",id:menu.id,name:name.trim()});}}/>
     </>:menu.phase==="clone"?<>
      <Line>{menu.kind==="room"?"Copy this room and its item layout.":"Copy this item’s name and quantity."} Photos, ratings and observations aren’t copied.</Line>
      <Action label={menu.kind==="room"?"Clone room":"Clone item"} icon="copy-outline" disabled={menuWork.busy} onPress={()=>commitMenu({action:"clone",id:menu.id})}/>
     </>:<>
      <Line>{menu.kind==="room"?"This removes the room, its items and their photographs from this draft.":"This removes the item and its photographs from this draft."} This cannot be undone.</Line>
      <Action kind="danger" label={menu.kind==="room"?"Delete room":"Delete item"} icon="trash-outline" disabled={menuWork.busy} onPress={()=>commitMenu({action:"delete",id:menu.id})}/>
     </>}
     {menuWork.error&&menu.phase!=="menu"&&<Line>{menuWork.error}</Line>}
     <Action kind="secondary" label="Cancel" disabled={menuWork.busy} onPress={closeMenu}/>
    </View>}
    </KeyboardScroll>
   </SafeAreaView>
   </SafeAreaProvider>
  </Modal>
 </Screen>;
}
