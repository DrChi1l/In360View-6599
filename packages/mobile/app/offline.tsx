import {RoomQuickMenu} from "@/components/room-quick-menu";
import {roomEvidenceCount,roomDeletionReason} from "@/lib/room-quick-actions";
import {PhotoPlacementCard,PhotoAssessmentFields} from "@/components/place-and-assess";
import {assessmentPatch,blankPhotoAssessment,readPhotoAssessment,type AssessmentSubject,type PhotoAssessment} from "@/lib/photo-assessment";
import {GuruReportWriting} from "@/components/guru-report-writing";
import {GuruPhonePhotoPilot} from "@/components/guru-phone-photo-pilot";
import {guruPhonePilotEnabled} from "@/lib/guru-phone-model";
import {offlineStartProperties} from "@/lib/offline-start";
import {syncNewInspection} from "@/lib/offline-new-sync";
import * as Crypto from "expo-crypto";
import {client} from "@/lib/api";
import {createOfflineAutosave} from "@/lib/offline-autosave";
import {useNetworkState} from "expo-network";
import {ReportGalleryControl} from "@/components/report-gallery-control";
import {PhotoStorageAdvice,assertPhotoWriteSpace} from "@/components/photo-storage-advice";
import { useEffect,useRef,useState } from "react";
import { Alert,AppState,BackHandler,Image,Text,View,Pressable } from "react-native";
import {FocusInput} from "@/components/keyboard-scroll";
import { type CameraView,useCameraPermissions } from "expo-camera";
import {PinchCamera} from "@/components/pinch-camera";
import {ITEM_PHOTO_LIMIT,itemPhotoSlots} from "../../web/src/api/lib/evidence-photo-limits";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import { clearSyncedPhotoCopies,countOfflinePhotos,listOfflinePhotos,movePendingOfflinePhoto,offlinePhotoPreview,queueOfflinePhoto,removeOfflinePhoto,syncOfflinePhotos,type OfflinePhoto } from "@/lib/offline-photos";
import { useRouter,useLocalSearchParams } from "expo-router";
import { Screen,Panel,Line,Action,reportType } from "@/components/mobile-ui";
import { useColors } from "@/hooks/use-colors";
import { sessionUserId,useSession } from "@/lib/session";
import { enableVault,unlockVault,listDrafts,downloadDraft,saveDraft,conditions,cleanliness,emptySummary,emptyOfflineChecks,type OfflineChecks,listOfflineProperties,prepareOfflineProperty,newOfflineReport,offlineCreatePayload,markOfflineDraftSynced,localId,type OfflineProperty,type LocalInspectionType,type LocalSummary,type Vault,type LocalDraft,type DraftRow,type LocalRoom,type LocalItem } from "@/lib/offline";

export default function Offline(){
 const c=useColors(),router=useRouter(),session=useSession();
 const cache=useQueryClient(), camera=useRef<CameraView>(null);
 const [permission,requestPermission]=useCameraPermissions();
 const [pinching,setPinching]=useState(false);
 const [cameraOpen,showCamera]=useState(false),[cameraReady,setCameraReady]=useState(false);
 const [preview,setPreview]=useState<{id:string;uri:string}|null>(null),[reviewPhotos,setReviewPhotos]=useState(false);
 const [photoItem,setPhotoItem]=useState<string|null>(null);
 const [photos,setPhotos]=useState<OfflinePhoto[]>([]),[counts,setCounts]=useState<Record<string,number>>({});
 const menuSort=useRef<{draftId:string;roomId:string}|null>(null);
 const [sortBatch,setSortBatch]=useState<ImagePicker.ImagePickerAsset[]>([]);
 const [offlineAssessment,setOfflineAssessment]=useState<{photoId:string;uri:string;subject:AssessmentSubject}|null>(null);
 const [assessmentError,setAssessmentError]=useState("");
 const [progress,setProgress]=useState<{done:number;total:number}|null>(null);
 const {reportId,openSaved,roomId:initialRoom,itemId:initialItem,prepareProperty,entry}=useLocalSearchParams<{reportId?:string;openSaved?:string;roomId?:string;itemId?:string;prepareProperty?:string;entry?:string}>();
 const newReportEntry=entry==="new-report";
 const [properties,setProperties]=useState<OfflineProperty[]>([]),[newRoom,setNewRoom]=useState(""),[newItem,setNewItem]=useState("");
 const network=useNetworkState(),offline=network.isConnected===false||network.isInternetReachable===false;
 const [vault,setVault]=useState<Vault|null>(null),[rows,setRows]=useState<DraftRow[]>([]),[draft,setDraft]=useState<LocalDraft|null>(null),[roomId,setRoomId]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const active=useRef<Vault|null>(null),mounted=useRef(true),inFlight=useRef(false);
 const [changed,setChanged]=useState(false);
 const draftRef=useRef<LocalDraft|null>(null);
 const autosave=useRef<ReturnType<typeof createOfflineAutosave<LocalDraft>>|null>(null);
 const saveSignal=useRef<Promise<void>|null>(null);
 function showDraft(value:LocalDraft|null){draftRef.current=value;setDraft(value);}
 function openSelectedRoom(d:LocalDraft){
  const room=d.rooms.find(r=>r.id===initialRoom);
  setRoomId(room?.id??null);setPhotoItem(room?.items.find(i=>i.id===initialItem)?.id??null);
 }
 function resetCamera(){setPinching(false);showCamera(false);setCameraReady(false);setPreview(null);setReviewPhotos(false);}
 function closeVault(){
  const v=active.current;active.current=null;setVault(null);showDraft(null);autosave.current=null;saveSignal.current=null;setChanged(false);setRows([]);setProperties([]);setRoomId(null);setPhotoItem(null);
  setPhotos([]);setCounts({});resetCamera();if(v)void v.db.closeAsync().catch(()=>{});
 }
 async function refresh(v:Vault,id?:string){
  const [next,totals,list,places]=await Promise.all([listDrafts(v),countOfflinePhotos(v),id?listOfflinePhotos(v,id):[],listOfflineProperties(v)]);
  if(mounted.current&&active.current===v){setRows(next);setCounts(totals);setProperties(places);if(id)setPhotos(list);}
 }
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;const v=active.current;if(v)void Promise.resolve(autosave.current?.flush()).catch(()=>{}).finally(()=>{if(active.current===v)active.current=null;return v.db.closeAsync().catch(()=>{});});};},[]);
 useEffect(()=>{if(vault&&session&&session.userId!==vault.owner)closeVault();},[vault,session?.userId]);
 // Never route away while the newest draft is still writing.
 useEffect(()=>{
  const sub=AppState.addEventListener("change",state=>{
   const v=active.current;
   if(state!=="background"||inFlight.current||!v)return;
   resetCamera();
   void (autosave.current?.flush()??Promise.resolve()).then(()=>{if(active.current===v&&AppState.currentState==="background"&&!inFlight.current)closeVault();}).catch(()=>{});
  });
  const back=BackHandler.addEventListener("hardwareBackPress",()=>inFlight.current||!!autosave.current?.pending());
  return()=>{sub.remove();back.remove();};
 },[]);
 async function run(fn:()=>Promise<void>){if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");setMessage("");try{await fn();}catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Offline operation failed.");}finally{inFlight.current=false;if(mounted.current)setBusy(false);}}
 async function open(online=false){
  if(online&&!session)throw Error("Sign in online first.");
  const v=online?await enableVault(session!.userId):await unlockVault();
  if(!mounted.current||(sessionUserId()&&sessionUserId()!==v.owner)){await v.db.closeAsync();if(mounted.current)throw Error("Sign in to the account that owns the offline workspace.");return;}
  active.current=v;setVault(v);
  autosave.current=createOfflineAutosave(async value=>{
   const owner=sessionUserId();
   if(active.current!==v||(owner&&owner!==v.owner))throw Error("The active account changed.");
   await saveDraft(v,value);
  });
  await refresh(v);
  if(openSaved==="1"&&typeof reportId==="string"){
   const row=await v.db.getFirstAsync<DraftRow>("SELECT id,payload,dirty,savedAt FROM drafts WHERE id=? AND owner=?",reportId,v.owner);
   if(row&&mounted.current&&active.current===v){await refresh(v,row.id);if(mounted.current&&active.current===v){const d:LocalDraft=JSON.parse(row.payload);showDraft(d);openSelectedRoom(d);}}
  }
 }
 async function select(row:DraftRow){if(changed||!vault)return;const d:LocalDraft=JSON.parse(row.payload);await refresh(vault,d.id);showDraft(d);setRoomId(null);setPhotoItem(null);resetCamera();setMessage(row.dirty?"Notes saved on this device, not uploaded.":"Downloaded from website.");}
 async function download(){
  const v=active.current;if(!v||typeof reportId!=="string")return;
  const d=await downloadDraft(v,reportId);await refresh(v,d.id);
  if(active.current!==v||!mounted.current)return;
  showDraft(d);resetCamera();openSelectedRoom(d);setChanged(false);setMessage("Report saved for offline use.");
 }
 async function prepare(){await open(true);if(draftRef.current?.id===reportId){setMessage("Opened the copy already on this phone.");return;}await download();}
 function watchSave(task:Promise<void>){
  saveSignal.current=task;
  void task.then(()=>{
   if(mounted.current&&saveSignal.current===task){setChanged(false);setError("");}
  }).catch(()=>{
   if(mounted.current&&saveSignal.current===task){setChanged(true);setError("Changes haven’t been saved. Free up space if needed and tap Retry saving notes.");}
  });
 }
 function updateDraft(apply:(d:LocalDraft)=>LocalDraft){
  const d=draftRef.current,a=autosave.current;
  if(!d||!a||inFlight.current||d.syncStarted||d.synced)return;
  const next=apply(d);showDraft(next);setChanged(true);setMessage("");watchSave(a.queue(next));
 }
 function updateRoom(p:Partial<LocalRoom>){updateDraft(d=>({...d,ready:undefined,rooms:d.rooms.map(r=>r.id===roomId?{...r,...p}:r)}));}
 function updateItem(id:string,p:Partial<LocalItem>){updateDraft(d=>({...d,ready:undefined,rooms:d.rooms.map(r=>r.id===roomId?{...r,items:r.items.map(i=>i.id===id?{...i,...p}:i)}:r)}));}
 async function save(){if(autosave.current){const task=autosave.current.flush();watchSave(task);await task;}}
 async function saveProperty(){
  const v=active.current;if(!v||typeof prepareProperty!=="string"||offline)return;
  await prepareOfflineProperty(v,prepareProperty);await refresh(v);setMessage("Property saved. You can start a new report here with no connection.");
 }
 async function makeReport(property:OfflineProperty,type:LocalInspectionType){
  const v=active.current;if(!v)return;
  const d=await newOfflineReport(v,property,type);await refresh(v,d.id);
  if(active.current!==v||!mounted.current)return;
  showDraft(d);setRoomId(null);setPhotoItem(null);setNewRoom("");setNewItem("");resetCamera();setMessage("New report saved on this phone only.");
 }
 function addRoom(){
  const name=newRoom.trim();if(!name||!draft?.localNew||draft.rooms.length>=150)return;
  const id=localId("roo");
  updateDraft(d=>({...d,ready:undefined,rooms:[...d.rooms,{id,name,condition:null,cleanliness:null,notes:"",completed:false,items:[]}]}));
  setNewRoom("");setRoomId(id);setPhotoItem(null);resetCamera();
 }
 function addItem(){
  const name=newItem.trim();if(!name||!room||!draft?.localNew||room.items.length>=100||draft.rooms.reduce((n,r)=>n+r.items.length,0)>=2500)return;
  const id=localId("itm");
  updateDraft(d=>({...d,ready:undefined,rooms:d.rooms.map(r=>r.id===room.id?{...r,completed:false,items:[...r.items,{id,name,condition:null,cleanliness:null,description:"",notes:""}]}:r)}));
  setNewItem("");
 }
 const [showChecks,setShowChecks]=useState(false);
 function editChecks(run:(checks:OfflineChecks)=>OfflineChecks){
  updateDraft(d=>({...d,ready:undefined,checks:run(d.checks??emptyOfflineChecks)}));
 }
 function editSummary(patch:Partial<LocalSummary>){updateDraft(d=>({...d,ready:undefined,summary:{...(d.summary??emptySummary),...patch}}));}
 async function syncNew(){
  const d=draftRef.current,v=active.current;
  if(!d?.localNew||!d.ready||d.synced||!v)return;
  const guard=()=>{if(sessionUserId()!==v.owner||active.current!==v)throw Error("Reconnect and sign in with the original account.");};
  guard();await autosave.current?.flush();guard();
  const snapshot={...d,syncStarted:true};
  try{
   await syncNewInspection({
    persist:async()=>{await saveDraft(v,snapshot);guard();showDraft(snapshot);},
    createOnlineDraft:async()=>{guard();await client.inspection.createOfflineDraft(offlineCreatePayload(snapshot));},
    uploadPhotos:async()=>{guard();return syncOfflinePhotos(v,snapshot.id,(done,total)=>{if(mounted.current)setProgress({done,total});});},
    finishOnlineReport:async()=>{
     guard();const photoIds=(await listOfflinePhotos(v,snapshot.id)).map(p=>p.id);guard();
     return client.inspection.finishOfflineImport({reportId:snapshot.id,completionId:d.ready!,roomIds:d.rooms.map(r=>r.id),photoIds});
    },
    recordSynced:async()=>{guard();const saved={...snapshot,synced:true};await markOfflineDraftSynced(v,saved);showDraft(saved);}
   });
   setMessage("Report synced. Open the online report to sign, generate the PDF or send it.");
  }finally{setProgress(null);await refresh(v,snapshot.id);void cache.invalidateQueries();}
 }
 const editingDisabled=busy||!!draft?.syncStarted||!!draft?.synced;
 const invalidChecks=!!(draft?.checks?.meters.some(r=>!r.meterType.trim())||draft?.checks?.keys.some(r=>!r.description.trim())||draft?.checks?.alarms.some(r=>!r.alarmType.trim()));
 const room=draft?.rooms.find(r=>r.id===roomId);
 const target={roomId:room?.id??null,itemId:room?photoItem:null};
 const pendingCount=photos.filter(p=>!p.synced).length;
 const targetPhotos=photos.filter(p=>p.roomId===target.roomId&&p.itemId===target.itemId);
 const itemRemaining=target.itemId?itemPhotoSlots(draft?.photoCounts?.[target.itemId]??0,targetPhotos.filter(p=>!draft?.uploadedPhotoIds?.includes(p.id)).length):null;
 const targetName=photoItem&&room?room.items.find(i=>i.id===photoItem)?.name:room?.name??"Report overview";
 function destination(item:string|null){resetCamera();setPhotoItem(item);setMessage("");}
 useEffect(()=>{setSortBatch([]);setOfflineAssessment(null);setAssessmentError("");},[draft?.id,room?.id]);
 async function pickRoomBatch(){
  if(!vault||!draft?.localNew||!room||draft.ready||draft.synced||draft.syncStarted||sortBatch.length)return;
  assertPhotoWriteSpace();
  const picked=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsMultipleSelection:true,selectionLimit:25,quality:1});
  if(!picked.canceled&&mounted.current&&active.current===vault)setSortBatch(picked.assets.slice(0,25));
 }
 async function placeRoomBatchPhoto(itemId:string|null){
  const current=draftRef.current,original=sortBatch[0];
  const existing=offlineAssessment;
  const r=current?.rooms.find(x=>x.id===room?.id);
  if(!vault||active.current!==vault||!current?.localNew||current.ready||current.syncStarted||current.synced||!r||(!original&&!existing))return;
  const subject=itemId===null?r:r.items.find(x=>x.id===itemId);
  if(!subject)throw Error("This item is no longer in the room.");
  if(existing?.subject.id===itemId)return;
  const photoId=existing?.photoId??"offline-"+Crypto.randomUUID();
  const uri=existing?.uri??original.uri;
  let gallery:string|undefined;
  if(existing){await movePendingOfflinePhoto(vault,current,photoId,{roomId:r.id,itemId});}
  else{assertPhotoWriteSpace();gallery=await queueOfflinePhoto(vault,current,{roomId:r.id,itemId},original,"",photoId);}
  if(mounted.current&&active.current===vault&&AppState.currentState==="active"){
   setAssessmentError("");setOfflineAssessment({photoId,uri,subject:{id:itemId,name:itemId===null?"Room overview":subject.name,base:readPhotoAssessment(subject)}});
   if(gallery==="failed")setMessage("Saved to the offline draft. The optional camera roll copy could not be saved.");
  }
  await refresh(vault,current.id);
 }
 function finishOfflineAssessment(){
  setOfflineAssessment(null);setAssessmentError("");setSortBatch(old=>old.slice(1));
 }
 async function saveOfflineAssessment(value:PhotoAssessment){
  if(!offlineAssessment||inFlight.current||!vault||!draft?.localNew||draft.ready||draft.syncStarted||draft.synced||!room||active.current!==vault)return;
  const {id,base}=offlineAssessment.subject;
  const patch=assessmentPatch(base,value);
  if(Object.keys(patch).length){
   if(id!==null&&!room.items.some(i=>i.id===id)){setAssessmentError("This item is no longer in the room.");return;}
   if(id===null)updateRoom(patch);else updateItem(id,patch);
  }
  // Wait for the current encrypted draft write before the next photo.
  if(inFlight.current)return;
  inFlight.current=true;setBusy(true);
  try{await save();if(mounted.current&&active.current===vault)finishOfflineAssessment();}
  catch{if(mounted.current)setAssessmentError("Could not save the assessment. Try again; your photo stays in the draft.");}
  finally{
   inFlight.current=false;
   if(mounted.current){setBusy(false);if(AppState.currentState==="background"&&active.current===vault&&!autosave.current?.pending())closeVault();}
  }
 }
 async function undoOfflinePlacement(){
  if(!offlineAssessment||!draft||!vault||active.current!==vault||draft.ready||draft.synced||draft.syncStarted)return;
  const current=offlineAssessment;
  await removeOfflinePhoto(vault,draft.id,current.photoId);
  if(mounted.current&&active.current===vault){setOfflineAssessment(null);setAssessmentError("");}
  await refresh(vault,draft.id);
 }
 useEffect(()=>{
  const request=menuSort.current;
  if(!request||request.draftId!==draft?.id||request.roomId!==room?.id)return;
  const timer=setTimeout(()=>{
   if(menuSort.current!==request)return;
   menuSort.current=null;void run(pickRoomBatch);
  },350);
  return()=>clearTimeout(timer);
 },[draft?.id,room?.id]);
 async function writeRoomFromMenu(targetId:string,patch:Partial<Pick<LocalRoom,"name"|"completed">>,remove=false){
  const current=draftRef.current;
  if(!vault||active.current!==vault||!current?.localNew||current.ready||current.syncStarted||current.synced||inFlight.current||!autosave.current||autosave.current.pending())
   throw Error("Save any pending edits, then reopen the room options.");
  const target=current.rooms.find(r=>r.id===targetId);
  if(!target)throw Error("This room is no longer in the draft.");
  inFlight.current=true;setBusy(true);
  try{
   if(remove){
    const linked=await listOfflinePhotos(vault,current.id);
    const reason=roomDeletionReason(current.rooms.length,roomEvidenceCount(target,linked),true);
    if(reason)throw Error(reason);
   }
   const a=autosave.current;
   if(active.current!==vault||draftRef.current!==current||!a)
    throw Error("The active draft changed. Reopen the room list.");
   const next={...current,ready:undefined,rooms:remove?current.rooms.filter(r=>r.id!==targetId):current.rooms.map(r=>r.id===targetId?{...r,...patch}:r)};
   await saveDraft(vault,next);
   if(mounted.current&&active.current===vault){showDraft(next);setChanged(false);setMessage(remove?"Room deleted from this offline draft.":patch.name?"Room name saved on this phone.":patch.completed?"Room marked complete on this phone.":"Room reopened on this phone.");}
  }finally{
   inFlight.current=false;
   if(mounted.current){setBusy(false);if(AppState.currentState==="background"&&active.current===vault&&!autosave.current?.pending())closeVault();}
  }
 }
 async function takePhoto(){
  if(draft?.ready||draft?.syncStarted||draft?.synced)return;
  if(!cameraReady||!vault||!draft||itemRemaining===0)return;
  assertPhotoWriteSpace();
  const photo=await camera.current?.takePictureAsync({quality:.9});
  if(!photo)throw Error("No photograph was saved. Please retake it.");
  const gallery=await queueOfflinePhoto(vault,draft,target,{uri:photo.uri,width:photo.width,owned:true},"");
  await refresh(vault,draft.id);setMessage("Photo saved in the Offline workspace. Not uploaded."+(gallery==="failed"?" Camera roll copy failed; check Photos permission and storage.":""));
 }
 async function addPhotos(){
  if(draft?.ready||draft?.syncStarted||draft?.synced)return;
  if(!vault||!draft)return;
  assertPhotoWriteSpace();
  const limit=itemRemaining??30;
  if(!limit)throw Error(`This item has reached its ${ITEM_PHOTO_LIMIT}-photo limit.`);
  const pick=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsMultipleSelection:limit>1,selectionLimit:limit,quality:1});
  if(pick.canceled)return;
  let saved=0,galleryFailures=0;try{
   for(const image of pick.assets.slice(0,limit)){if((await queueOfflinePhoto(vault,draft,target,image,""))==="failed")galleryFailures++;saved++;}
  }finally{
   await refresh(vault,draft.id);
   if(saved)setMessage(saved+" photo"+(saved===1?"":"s")+" saved in the Offline workspace. Not uploaded."+(galleryFailures?" Some camera roll copies could not be saved.":""));
  }
 }
 async function saveGuruPhonePhoto(image:ImagePicker.ImagePickerAsset,itemId:string|null){
  if(inFlight.current||changed||!vault||!draft||!room||active.current!==vault)throw Error("Reopen this room before saving the photo.");
  const current=draftRef.current;
  const currentRoom=current?.rooms.find(r=>r.id===room.id);
  if(!current||current.id!==draft.id||!currentRoom||current.ready||current.syncStarted||current.synced||
    (itemId!==null&&!currentRoom.items.some(i=>i.id===itemId)))throw Error("This photo destination has changed. Choose it again.");
  inFlight.current=true;setBusy(true);
  try{
   assertPhotoWriteSpace();
   if(itemId){
    const latest=await listOfflinePhotos(vault,current.id);
    const queued=latest.filter(p=>p.itemId===itemId&&!current.uploadedPhotoIds?.includes(p.id)).length;
    if(itemPhotoSlots(current.photoCounts?.[itemId]??0,queued)===0)throw Error("This item has reached its photo limit. Choose another destination.");
   }
   if(active.current!==vault||AppState.currentState!=="active"||(sessionUserId()&&sessionUserId()!==vault.owner))throw Error("Reopen the offline workspace to save this photo.");
   const photoId="offline-"+Crypto.randomUUID();
   const gallery=await queueOfflinePhoto(vault,current,{roomId:currentRoom.id,itemId},image,"",photoId);
   const subject=itemId===null?currentRoom:currentRoom.items.find(i=>i.id===itemId);
   if(subject&&mounted.current&&active.current===vault&&AppState.currentState==="active"){
    setAssessmentError("");setOfflineAssessment({photoId,uri:image.uri,subject:{id:itemId,name:itemId===null?"Room overview":subject.name,base:readPhotoAssessment(subject)}});
   }
   setPhotoItem(itemId);
   if(gallery==="failed")setMessage("Photo saved locally, but its optional camera roll copy failed.");
   await refresh(vault,current.id).catch(()=>{if(mounted.current)setMessage("Photo saved locally. Reopen this draft to refresh the photo list.");});
  }finally{
   inFlight.current=false;
   if(mounted.current){
    setBusy(false);
    if(AppState.currentState!=="active"&&active.current===vault&&!autosave.current?.pending())closeVault();
   }
  }
 }
 async function sync(){
  if(!vault||!draft)return;resetCamera();
  try{
   const r=await syncOfflinePhotos(vault,draft.id,(done,total)=>{if(mounted.current)setProgress({done,total});});
   setMessage(r.synced+" synced and kept on this phone · "+r.remaining+" still waiting."+ (r.reason?" "+r.reason:""));
  }finally{
   setProgress(null);
   await refresh(vault,draft.id);
   void cache.invalidateQueries({queryKey:["inspection",draft.id]});
   void cache.invalidateQueries({queryKey:["guru-room",draft.id]});
   if(AppState.currentState==="background"&&!autosave.current?.pending())closeVault();
  }
 }
 const scopedProperty=typeof prepareProperty==="string"?prepareProperty:undefined;
 const startProperties=offlineStartProperties(properties,newReportEntry,scopedProperty);
 const photoActions=draft&&!draft.syncStarted&&!draft.synced&&!draft.ready&&<Panel><Line>Photos: {targetName}</Line><Line muted>{targetPhotos.filter(p=>!p.synced).length} waiting · {targetPhotos.filter(p=>p.synced).length} synced and kept on this phone</Line>
 {itemRemaining!==null&&<Line muted>{itemRemaining} of {ITEM_PHOTO_LIMIT} item slots remaining.</Line>}
 <Action icon="camera-outline" label={cameraOpen?"Close camera":"Take offline photos"} disabled={busy||(!cameraOpen&&itemRemaining===0)} onPress={()=>{if(cameraOpen)resetCamera();else showCamera(true);}}/>
 <Action icon="images-outline" label="Choose photos for offline storage" disabled={busy||changed||itemRemaining===0} onPress={()=>void run(addPhotos)}/>
 {guruPhonePilotEnabled&&draft.localNew&&room&&!cameraOpen&&<>
   {!sortBatch.length&&!offlineAssessment?<Action kind="secondary" icon="images-outline" label="Sort & assess room photos" disabled={busy||changed} onPress={()=>void run(pickRoomBatch)}/>:
    <PhotoPlacementCard key={sortBatch[0]?.uri??offlineAssessment?.photoId} uri={offlineAssessment?.uri??sortBatch[0]?.uri??""} room={room.name} position={sortBatch.length?sortBatch.length+" remaining":"Guru suggestion"} choices={[{id:null,name:"Room overview"},...room.items]} suggestions={[]} placed={offlineAssessment?.subject} disabled={busy||changed} onPlace={id=>void run(()=>placeRoomBatchPhoto(id))} onRemove={offlineAssessment?undefined:()=>setSortBatch(old=>old.slice(1))} undo={!!offlineAssessment} onUndo={()=>void run(undoOfflinePlacement)}>
     <PhotoAssessmentFields key={offlineAssessment?.subject.id??(offlineAssessment?"overview":"unplaced")} name={offlineAssessment?.subject.name??room.name} initial={offlineAssessment?.subject.base??blankPhotoAssessment} busy={busy} locationSelected={!!offlineAssessment} error={assessmentError||error} onSave={v=>void saveOfflineAssessment(v)} onSkip={finishOfflineAssessment}/>
    </PhotoPlacementCard>}
 </>}
 {guruPhonePilotEnabled&&draft.localNew&&room&&!cameraOpen&&!sortBatch.length&&!offlineAssessment&&<GuruPhonePhotoPilot key={draft.id+":"+room.id} room={room.name} items={room.items} disabled={busy||changed} onConfirm={saveGuruPhonePhoto}/>}
 {cameraOpen&&(permission?.granted?<><PinchCamera cameraRef={camera} height={320} onReady={()=>setCameraReady(true)} onPinchChange={setPinching}/>
 <Line muted>Pinch with two fingers to zoom in or out.</Line>
 <Action label="Take and save photo" disabled={busy||changed||!cameraReady||itemRemaining===0} onPress={()=>void run(takePhoto)}/></>:<Action label="Allow camera access" disabled={busy} onPress={()=>void requestPermission()}/>)}
 {targetPhotos.length>0&&<Action kind="quiet" label={reviewPhotos?"Hide saved photos":"Review saved photos"} disabled={busy} onPress={()=>{setReviewPhotos(!reviewPhotos);setPreview(null);}}/>}
 {reviewPhotos&&[...targetPhotos].reverse().map(p=><View key={p.id} style={{gap:6}}><Line muted>{new Date(p.capturedAt).toLocaleString()} · {p.synced?"Synced · on this phone":"On this phone · waiting to sync"}</Line>
  {preview?.id===p.id?<><Image source={{uri:preview.uri}} style={{width:"100%",height:180,borderRadius:6}} resizeMode="contain"/>
  <Action kind="quiet" label={p.synced?"Remove local copy":"Remove from queue"} disabled={busy} onPress={()=>Alert.alert("Remove this local photo?",p.synced?"The synced report photo will not be changed.":"It will not be included in the next sync.",[{text:"Keep photo",style:"cancel"},{text:"Remove",style:"destructive",onPress:()=>void run(async()=>{if(vault&&draft){await removeOfflinePhoto(vault,draft.id,p.id);setPreview(null);await refresh(vault,draft.id);}})}])}/></>:<Action kind="quiet" label="Preview saved photo" disabled={busy} onPress={()=>void run(async()=>{if(vault&&draft)setPreview({id:p.id,uri:await offlinePhotoPreview(vault,draft.id,p.id)});})}/>}</View>)}</Panel>;
 const field={color:c.foreground,borderWidth:1,borderColor:c.border,borderRadius:6,padding:12,minHeight:64,fontSize:15};
 function chips<T extends string>(title:string,values:readonly T[],selected:T|null,set:(v:T|null)=>void){return <><Line muted>{title}</Line><View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{values.map(v=><Pressable key={v} disabled={editingDisabled||!!draft?.ready} accessibilityRole="button" accessibilityState={{selected:v===selected}} onPress={()=>set(v===selected?null:v)} style={{padding:10,minHeight:44,borderRadius:6,backgroundColor:v===selected?c.primary:c.secondary}}><Text style={{color:v===selected?c.primaryForeground:c.foreground}}>{v.replaceAll("_"," ")}</Text></Pressable>)}</View></>;}
 return <Screen startup={{screen:"offline",state:"ready"}} compact scrollEnabled={!pinching} title="Offline inspections" subtitle={offline?"No signal · working on this phone":"Encrypted drafts · manual photo sync"}>
 {!vault?<><Line>{newReportEntry?"Unlock the offline workspace to start a report on this phone. For a property you haven’t prepared yet, set it up while connected.":"Download draft reports while connected. Unlock them with your device biometrics when offline."}</Line><Action label={busy?"Unlocking…":"Unlock saved drafts"} disabled={busy} onPress={()=>void run(()=>open())}/>{session&&<><Line muted>Only enable offline storage on a device you control. Synced photo copies are kept here until you clear them. Downloaded drafts and queued photos are kept encrypted on this device and unlocked with your device biometrics. Queued photos upload only when you tap Sync photos.</Line><Action kind="secondary" label="Enable or renew offline storage" disabled={busy||offline} onPress={()=>void run(async()=>{await open(true);if(newReportEntry&&scopedProperty){const v=active.current;if(v){const saved=await listOfflineProperties(v);if(!saved.some(p=>p.id===scopedProperty))await saveProperty();}}})}/>{typeof reportId==="string"&&!offline&&<Action label="Download & work offline" disabled={busy} onPress={()=>void run(prepare)}/>}</>}</>:<>
 {typeof reportId==="string"&&session&&<Action label="Download selected draft" disabled={busy||changed||offline} onPress={()=>void run(download)}/>}
 {scopedProperty&&session&&(!newReportEntry||!startProperties.length)&&<Action label="Save this property for offline reports" disabled={busy||offline} onPress={()=>void run(saveProperty)}/>}
 <Line muted>{rows.length} saved on this phone · {rows.filter(r=>r.dirty).length} saved locally, not uploaded</Line>
 {newReportEntry&&!draft&&!startProperties.length&&<Line muted>{scopedProperty?(offline?"This property isn’t on this phone. Reconnect to prepare it for offline reports.":"Save this property to this phone, then choose an inspection type."):("No properties are prepared. Open a property while online and use Offline from the new inspection screen.")}</Line>}
 {!draft&&startProperties.map(p=><Panel key={p.id}><Line>{p.address}</Line><Line muted>Start a new report on this phone. Nothing is created online until you sync.</Line>{(["check_in","check_out","mid_term","inventory_only"] as const).map(type=><Action key={type} kind="secondary" label={"New "+reportType(type)} disabled={busy} onPress={()=>void run(()=>makeReport(p,type))}/>)}</Panel>)}
 {!draft&&rows.map(r=>{const d:LocalDraft=JSON.parse(r.payload);return <Panel key={r.id}><Line>{d.address}</Line><Line muted>{reportType(d.type)} · {counts[r.id]??0} photos waiting{r.dirty?" · local notes not uploaded":""}</Line><Action label="Open draft" disabled={busy} onPress={()=>void run(()=>select(r))}/></Panel>;})}
 {draft&&<><Panel><Line>{draft.address}</Line><Line muted>{reportType(draft.type)} · {draft.reference}</Line><Line muted>{changed?"Changes waiting for a secure save":"Notes and ratings save automatically on this phone"}</Line><Line>{pendingCount} waiting to sync · {photos.length-pendingCount} synced copies kept</Line>
 {progress&&<Line muted>Synced {progress.done} of {progress.total}…</Line>}
 {draft.localNew?<><Line muted>{draft.synced?"Online report created":draft.syncStarted?"Sync started. Retry to finish uploading the same report.":draft.ready?"Inspection complete on this phone. Nothing has been submitted.":"Local draft only. No online report exists yet."}</Line>
 {!draft.ready&&<Action label="Finish on this phone" disabled={editingDisabled||changed||invalidChecks||!draft.rooms.length||draft.rooms.some(r=>!r.completed)} onPress={()=>updateDraft(d=>({...d,ready:Crypto.randomUUID()}))}/>}
 {!!draft.ready&&!draft.syncStarted&&<Action kind="quiet" label="Reopen offline draft" disabled={editingDisabled||changed} onPress={()=>updateDraft(d=>({...d,ready:undefined}))}/>}
 {!!draft.ready&&!draft.synced&&<Action icon="cloud-upload-outline" label="Create online report & sync" disabled={busy||changed||offline||!session||session.userId!==vault.owner} onPress={()=>Alert.alert("Create the online report?","This uploads the report and photos. Nothing is sent to the tenant automatically.",[{text:"Cancel",style:"cancel"},{text:"Sync report",onPress:()=>void run(syncNew)}])}/>}
 {draft.synced&&session&&<Action label="Open online report" disabled={busy||offline} onPress={()=>router.push({pathname:"/inspection",params:{id:draft.id}})}/>}</>:<Action icon="cloud-upload-outline" label="Sync photos" disabled={busy||changed||offline||!pendingCount||!session||session.userId!==vault.owner} onPress={()=>void run(sync)}/>}
 {photos.length>pendingCount&&(!draft.localNew||draft.synced)&&<Action kind="quiet" label="Clear synced copies from this phone" disabled={busy} onPress={()=>Alert.alert("Clear synced copies?","Report photos on the server and unsynced photos on this phone will stay untouched.",[{text:"Cancel",style:"cancel"},{text:"Clear copies",style:"destructive",onPress:()=>void run(async()=>{if(vault&&draft){await clearSyncedPhotoCopies(vault,draft.id);setPreview(null);await refresh(vault,draft.id);}})}])}/>}
 <PhotoStorageAdvice/>
 <ReportGalleryControl owner={vault.owner} reportId={draft.id} disabled={busy}/>
 {!session&&pendingCount>0&&<Line muted>To sync, reconnect and sign in to the same account, then reopen this draft and tap Sync photos.</Line>}<Action label={busy?"Saving…":"Retry saving notes"} disabled={busy||!changed} onPress={()=>void run(save)}/><Action label="Back to offline drafts" disabled={busy||changed} onPress={()=>{showDraft(null);setRoomId(null);setPhotoItem(null);resetCamera();}}/></Panel>
 {!room&&draft.localNew&&<Panel><Line>Inspection summary</Line>
 {chips("Tenant present",["yes","no"] as const,(draft.summary?.tenantPresent?"yes":"no"),v=>editSummary({tenantPresent:v==="yes"}))}
 {(["weather","summaryNotes","maintenanceIssues","tenantObservations"] as const).map(key=><FocusInput key={key} accessibilityLabel={({weather:"Weather",summaryNotes:"Summary",maintenanceIssues:"Maintenance issues",tenantObservations:"Tenant observations"})[key]} placeholder={({weather:"Weather",summaryNotes:"Summary",maintenanceIssues:"Maintenance issues",tenantObservations:"Tenant observations"})[key]} editable={!editingDisabled&&!draft.ready} multiline={key!=="weather"} maxLength={key==="weather"?120:6000} style={field} value={draft.summary?.[key]??""} onChangeText={text=>editSummary({[key]:text})}/>)}
 <Action kind="quiet" label={showChecks?"Hide property checks":"Meters, keys and alarms"} onPress={()=>setShowChecks(v=>!v)}/>
 {showChecks&&<>{(["meters","keys","alarms"] as const).map(group=>{
  const entries=(draft.checks??emptyOfflineChecks)[group];
  return <View key={group} style={{gap:8}}><Line>{group==="meters"?"Meter readings":group==="keys"?"Keys handed over":"Alarm checks"}</Line>
   {entries.map((entry,index)=><View key={index} style={{gap:6}}>
    {Object.entries(entry).map(([key,value])=>key==="status"
     ?<View key={key}>{chips("Alarm status",["working","not_working","missing","not_tested"] as const,value as OfflineChecks["alarms"][number]["status"],v=>{if(v)editChecks(c=>({...c,alarms:c.alarms.map((a,i)=>i===index?{...a,status:v}:a)}));})}</View>
     :<FocusInput key={key} style={field} placeholder={key.replace(/([a-z])([A-Z])/g,"$1 $2")} accessibilityLabel={key.replace(/([a-z])([A-Z])/g,"$1 $2")} editable={!editingDisabled&&!draft.ready} keyboardType={key==="quantity"?"number-pad":"default"} maxLength={key==="notes"?1000:key==="description"?160:key==="quantity"?2:(key==="meterType"||key==="alarmType")?60:120} value={String(value)} onChangeText={text=>{
       if(key==="quantity"&&!/^\d{0,2}$/.test(text))return;
       editChecks(c=>({...c,[group]:c[group].map((row,i)=>i===index?{...row,[key]:key==="quantity"?Number(text):text}:row)}));
     }}/>)}
    <Action kind="quiet" label="Remove offline entry" disabled={editingDisabled||!!draft.ready} onPress={()=>editChecks(c=>({...c,[group]:c[group].filter((_,i)=>i!==index)}))}/>
   </View>)}
   <Action kind="secondary" label={group==="meters"?"Add meter reading":group==="keys"?"Add keys":"Add alarm"} disabled={editingDisabled||!!draft.ready||entries.length>=50} onPress={()=>editChecks(c=>group==="meters"?{...c,meters:[...c.meters,{meterType:"Electricity",reading:"",serialNumber:"",location:"",notes:""}]}:group==="keys"?{...c,keys:[...c.keys,{description:"Front door keys",quantity:1,notes:""}]}:{...c,alarms:[...c.alarms,{alarmType:"Smoke alarm",location:"",status:"not_tested",notes:""}]})}/>
  </View>;
 })}</>}
 <Line muted>{invalidChecks?"Each property check needs a type or description.":"Finish all rooms before marking this report ready."}</Line>
 <FocusInput accessibilityLabel="New room name" placeholder="New room name" editable={!editingDisabled&&!draft.ready} maxLength={120} style={field} value={newRoom} onChangeText={setNewRoom}/>
 <Action label="Add room" disabled={editingDisabled||!!draft.ready||!newRoom.trim()} onPress={addRoom}/></Panel>}
 {!room&&photoActions}
 {!room&&draft.rooms.map(r=><Panel key={r.id}><View style={{flexDirection:"row",alignItems:"center",gap:6}}><View style={{flex:1,gap:4}}><Line>{r.name}</Line><Line muted>{r.items.length} items · {r.completed?"Completed":"In progress"}</Line></View>
 {guruPhonePilotEnabled&&draft.localNew&&!draft.ready&&!draft.syncStarted&&!draft.synced&&<RoomQuickMenu name={r.name} completed={r.completed} disabled={busy||changed}
  onRename={name=>writeRoomFromMenu(r.id,{name})}
  onToggle={()=>writeRoomFromMenu(r.id,{completed:!r.completed})}
  onSort={()=>{menuSort.current={draftId:draft.id,roomId:r.id};resetCamera();setPhotoItem(null);setRoomId(r.id);}}
  deleteWarning={roomDeletionReason(draft.rooms.length,roomEvidenceCount(r,photos),true)}
  deleteSummary={`Removes this room and its ${r.items.length} items from this offline draft. Rooms with saved photos cannot be deleted from this menu.`}
  onDelete={()=>writeRoomFromMenu(r.id,{},true)}/>}</View>
 <Action label="Open room" disabled={busy} onPress={()=>{resetCamera();setPhotoItem(null);setRoomId(r.id);}}/></Panel>)}
 {room&&<><Panel><Line>{room.name}</Line><Action kind="quiet" label="Select room overview photos" disabled={busy} onPress={()=>destination(null)}/>{chips("Room condition",conditions,room.condition,v=>updateRoom({condition:v}))}{chips("Room cleanliness",cleanliness,room.cleanliness,v=>updateRoom({cleanliness:v}))}<FocusInput accessibilityLabel="Room notes" editable={!editingDisabled&&!draft?.ready} multiline maxLength={4000} style={field} placeholder="Room notes" placeholderTextColor={c.mutedForeground} value={room.notes} onChangeText={notes=>updateRoom({notes})}/>{guruPhonePilotEnabled&&<GuruReportWriting key={"writing:"+room.id} name={room.name} condition={room.condition} cleanliness={room.cleanliness} value={room.notes} onApply={notes=>updateRoom({notes})} disabled={editingDisabled||!!draft.ready}/>}<Action label={room.completed?"Mark incomplete":"Mark room complete"} disabled={editingDisabled||!!draft.ready} onPress={()=>updateRoom({completed:!room.completed})}/></Panel>
 {photoActions}
 {draft.localNew&&<Panel><FocusInput accessibilityLabel="New item name" placeholder="New item name" editable={!editingDisabled&&!draft.ready} maxLength={160} style={field} value={newItem} onChangeText={setNewItem}/><Action label="Add item" disabled={editingDisabled||!!draft.ready||!newItem.trim()} onPress={addItem}/></Panel>}
 {room.items.map(i=><Panel key={i.id}><Line>{i.name}</Line>{draft.localNew&&<><Line muted>Quantity</Line><FocusInput accessibilityLabel={i.name+" quantity"} keyboardType="number-pad" editable={!editingDisabled&&!draft.ready} maxLength={2} style={field} value={String(i.quantity??1)} onChangeText={v=>{if(/^\d{0,2}$/.test(v))updateItem(i.id,{quantity:Number(v)});}}/>{draft.type==="check_out"&&chips("Change since previous inspection",["unchanged","changed","damaged","missing","cleaning_required"] as const,i.changeStatus??null,v=>updateItem(i.id,{changeStatus:v}))}</>}<Action kind="quiet" label={photoItem===i.id?"Selected photo item":"Select this item for photos"} disabled={busy} onPress={()=>destination(i.id)}/>{chips("Condition",conditions,i.condition,v=>updateItem(i.id,{condition:v}))}{chips("Cleanliness",cleanliness,i.cleanliness,v=>updateItem(i.id,{cleanliness:v}))}<FocusInput accessibilityLabel={i.name+" description"} editable={!editingDisabled&&!draft?.ready} multiline maxLength={4000} style={field} placeholder="Description" placeholderTextColor={c.mutedForeground} value={i.description} onChangeText={description=>updateItem(i.id,{description})}/><FocusInput accessibilityLabel={i.name+" observations"} editable={!editingDisabled&&!draft?.ready} multiline maxLength={4000} style={field} placeholder="Observations" placeholderTextColor={c.mutedForeground} value={i.notes} onChangeText={notes=>updateItem(i.id,{notes})}/>{guruPhonePilotEnabled&&<GuruReportWriting name={i.name} condition={i.condition} cleanliness={i.cleanliness} value={i.notes} onApply={notes=>updateItem(i.id,{notes})} disabled={editingDisabled||!!draft.ready}/>}</Panel>)}
 <Action label="Retry saving notes" disabled={busy||!changed} onPress={()=>void run(save)}/><Action label="Back to rooms" disabled={busy||changed} onPress={()=>{resetCamera();setPhotoItem(null);setRoomId(null);}}/></>}
 </>}
 </>}
 {error&&<Text accessibilityRole="alert" style={{color:c.destructive}}>{error}</Text>}{message&&<Line>{message}</Line>}
 <Line muted>For new offline reports, finish on this phone then sync to create the online report. Signing, PDFs and delivery need internet. Notes on a previously downloaded report still stay on the phone. Don’t uninstall or clear app data while work is waiting.</Line><Action label="Close offline workspace" disabled={busy||changed} onPress={()=>router.back()}/></Screen>;
}
