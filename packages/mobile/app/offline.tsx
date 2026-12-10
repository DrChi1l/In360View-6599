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
import { clearSyncedPhotoCopies,countOfflinePhotos,listOfflinePhotos,offlinePhotoPreview,queueOfflinePhoto,removeOfflinePhoto,syncOfflinePhotos,type OfflinePhoto } from "@/lib/offline-photos";
import { useRouter,useLocalSearchParams } from "expo-router";
import { Screen,Panel,Line,Action,reportType } from "@/components/mobile-ui";
import { useColors } from "@/hooks/use-colors";
import { sessionUserId,useSession } from "@/lib/session";
import { enableVault,unlockVault,listDrafts,downloadDraft,saveDraft,conditions,cleanliness,type Vault,type LocalDraft,type DraftRow,type LocalRoom,type LocalItem } from "@/lib/offline";

export default function Offline(){
 const c=useColors(),router=useRouter(),session=useSession();
 const cache=useQueryClient(), camera=useRef<CameraView>(null);
 const [permission,requestPermission]=useCameraPermissions();
 const [pinching,setPinching]=useState(false);
 const [cameraOpen,showCamera]=useState(false),[cameraReady,setCameraReady]=useState(false);
 const [preview,setPreview]=useState<{id:string;uri:string}|null>(null),[reviewPhotos,setReviewPhotos]=useState(false);
 const [photoItem,setPhotoItem]=useState<string|null>(null);
 const [photos,setPhotos]=useState<OfflinePhoto[]>([]),[counts,setCounts]=useState<Record<string,number>>({});
 const [progress,setProgress]=useState<{done:number;total:number}|null>(null);
 const {reportId,openSaved,roomId:initialRoom,itemId:initialItem}=useLocalSearchParams<{reportId?:string;openSaved?:string;roomId?:string;itemId?:string}>();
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
  const v=active.current;active.current=null;setVault(null);showDraft(null);autosave.current=null;saveSignal.current=null;setChanged(false);setRows([]);setRoomId(null);setPhotoItem(null);
  setPhotos([]);setCounts({});resetCamera();if(v)void v.db.closeAsync().catch(()=>{});
 }
 async function refresh(v:Vault,id?:string){
  const [next,totals,list]=await Promise.all([listDrafts(v),countOfflinePhotos(v),id?listOfflinePhotos(v,id):[]]);
  if(mounted.current&&active.current===v){setRows(next);setCounts(totals);if(id)setPhotos(list);}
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
  if(!d||!a||inFlight.current)return;
  const next=apply(d);showDraft(next);setChanged(true);setMessage("");watchSave(a.queue(next));
 }
 function updateRoom(p:Partial<LocalRoom>){updateDraft(d=>({...d,rooms:d.rooms.map(r=>r.id===roomId?{...r,...p}:r)}));}
 function updateItem(id:string,p:Partial<LocalItem>){updateDraft(d=>({...d,rooms:d.rooms.map(r=>r.id===roomId?{...r,items:r.items.map(i=>i.id===id?{...i,...p}:i)}:r)}));}
 async function save(){if(autosave.current){const task=autosave.current.flush();watchSave(task);await task;}}
 const room=draft?.rooms.find(r=>r.id===roomId);
 const target={roomId:room?.id??null,itemId:room?photoItem:null};
 const pendingCount=photos.filter(p=>!p.synced).length;
 const targetPhotos=photos.filter(p=>p.roomId===target.roomId&&p.itemId===target.itemId);
 const itemRemaining=target.itemId?itemPhotoSlots(draft?.photoCounts?.[target.itemId]??0,targetPhotos.filter(p=>!draft?.uploadedPhotoIds?.includes(p.id)).length):null;
 const targetName=photoItem&&room?room.items.find(i=>i.id===photoItem)?.name:room?.name??"Report overview";
 function destination(item:string|null){resetCamera();setPhotoItem(item);setMessage("");}
 async function takePhoto(){
  if(!cameraReady||!vault||!draft||itemRemaining===0)return;
  assertPhotoWriteSpace();
  const photo=await camera.current?.takePictureAsync({quality:.9});
  if(!photo)throw Error("No photograph was saved. Please retake it.");
  const gallery=await queueOfflinePhoto(vault,draft,target,{uri:photo.uri,width:photo.width,owned:true},"");
  await refresh(vault,draft.id);setMessage("Photo saved in the Offline workspace. Not uploaded."+(gallery==="failed"?" Camera roll copy failed; check Photos permission and storage.":""));
 }
 async function addPhotos(){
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
 const photoActions=draft&&<Panel><Line>Photos: {targetName}</Line><Line muted>{targetPhotos.filter(p=>!p.synced).length} waiting · {targetPhotos.filter(p=>p.synced).length} synced and kept on this phone</Line>
 {itemRemaining!==null&&<Line muted>{itemRemaining} of {ITEM_PHOTO_LIMIT} item slots remaining.</Line>}
 <Action icon="camera-outline" label={cameraOpen?"Close camera":"Take offline photos"} disabled={busy||(!cameraOpen&&itemRemaining===0)} onPress={()=>{if(cameraOpen)resetCamera();else showCamera(true);}}/>
 <Action icon="images-outline" label="Choose photos for offline storage" disabled={busy||changed||itemRemaining===0} onPress={()=>void run(addPhotos)}/>
 {cameraOpen&&(permission?.granted?<><PinchCamera cameraRef={camera} height={320} onReady={()=>setCameraReady(true)} onPinchChange={setPinching}/>
 <Line muted>Pinch with two fingers to zoom in or out.</Line>
 <Action label="Take and save photo" disabled={busy||changed||!cameraReady||itemRemaining===0} onPress={()=>void run(takePhoto)}/></>:<Action label="Allow camera access" disabled={busy} onPress={()=>void requestPermission()}/>)}
 {targetPhotos.length>0&&<Action kind="quiet" label={reviewPhotos?"Hide saved photos":"Review saved photos"} disabled={busy} onPress={()=>{setReviewPhotos(!reviewPhotos);setPreview(null);}}/>}
 {reviewPhotos&&[...targetPhotos].reverse().map(p=><View key={p.id} style={{gap:6}}><Line muted>{new Date(p.capturedAt).toLocaleString()} · {p.synced?"Synced · on this phone":"On this phone · waiting to sync"}</Line>
  {preview?.id===p.id?<><Image source={{uri:preview.uri}} style={{width:"100%",height:180,borderRadius:6}} resizeMode="contain"/>
  <Action kind="quiet" label={p.synced?"Remove local copy":"Remove from queue"} disabled={busy} onPress={()=>Alert.alert("Remove this local photo?",p.synced?"The synced report photo will not be changed.":"It will not be included in the next sync.",[{text:"Keep photo",style:"cancel"},{text:"Remove",style:"destructive",onPress:()=>void run(async()=>{if(vault&&draft){await removeOfflinePhoto(vault,draft.id,p.id);setPreview(null);await refresh(vault,draft.id);}})}])}/></>:<Action kind="quiet" label="Preview saved photo" disabled={busy} onPress={()=>void run(async()=>{if(vault&&draft)setPreview({id:p.id,uri:await offlinePhotoPreview(vault,draft.id,p.id)});})}/>}</View>)}</Panel>;
 const field={color:c.foreground,borderWidth:1,borderColor:c.border,borderRadius:6,padding:12,minHeight:64,fontSize:15};
 function chips<T extends string>(title:string,values:readonly T[],selected:T|null,set:(v:T|null)=>void){return <><Line muted>{title}</Line><View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{values.map(v=><Pressable key={v} disabled={busy} accessibilityRole="button" accessibilityState={{selected:v===selected}} onPress={()=>set(v===selected?null:v)} style={{padding:10,minHeight:44,borderRadius:6,backgroundColor:v===selected?c.primary:c.secondary}}><Text style={{color:v===selected?c.primaryForeground:c.foreground}}>{v.replaceAll("_"," ")}</Text></Pressable>)}</View></>;}
 return <Screen compact scrollEnabled={!pinching} title="Offline inspections" subtitle={offline?"No signal · working on this phone":"Encrypted drafts · manual photo sync"}>
 {!vault?<><Line>Download draft reports while connected. Unlock them with your device biometrics when offline.</Line><Action label={busy?"Unlocking…":"Unlock saved drafts"} disabled={busy} onPress={()=>void run(()=>open())}/>{session&&<><Line muted>Only enable offline storage on a device you control. Synced photo copies are kept here until you clear them. Downloaded drafts and queued photos are kept encrypted on this device and unlocked with your device biometrics. Queued photos upload only when you tap Sync photos.</Line><Action kind="secondary" label="Enable or renew offline storage" disabled={busy||offline} onPress={()=>void run(()=>open(true))}/>{typeof reportId==="string"&&!offline&&<Action label="Download & work offline" disabled={busy} onPress={()=>void run(prepare)}/>}</>}</>:<>
 {typeof reportId==="string"&&session&&<Action label="Download selected draft" disabled={busy||changed||offline} onPress={()=>void run(download)}/>}
 <Line muted>{rows.length} downloaded · {rows.filter(r=>r.dirty).length} saved locally, not uploaded</Line>
 {!draft&&rows.map(r=>{const d:LocalDraft=JSON.parse(r.payload);return <Panel key={r.id}><Line>{d.address}</Line><Line muted>{reportType(d.type)} · {counts[r.id]??0} photos waiting{r.dirty?" · local notes not uploaded":""}</Line><Action label="Open draft" disabled={busy} onPress={()=>void run(()=>select(r))}/></Panel>;})}
 {draft&&<><Panel><Line>{draft.address}</Line><Line muted>{reportType(draft.type)} · {draft.reference}</Line><Line muted>{changed?"Changes waiting for a secure save":"Notes and ratings save automatically on this phone"}</Line><Line>{pendingCount} waiting to sync · {photos.length-pendingCount} synced copies kept</Line>
 {progress&&<Line muted>Synced {progress.done} of {progress.total}…</Line>}
 <Action icon="cloud-upload-outline" label="Sync photos" disabled={busy||changed||offline||!pendingCount||!session||session.userId!==vault.owner} onPress={()=>void run(sync)}/>
 {photos.length>pendingCount&&<Action kind="quiet" label="Clear synced copies from this phone" disabled={busy} onPress={()=>Alert.alert("Clear synced copies?","Report photos on the server and unsynced photos on this phone will stay untouched.",[{text:"Cancel",style:"cancel"},{text:"Clear copies",style:"destructive",onPress:()=>void run(async()=>{if(vault&&draft){await clearSyncedPhotoCopies(vault,draft.id);setPreview(null);await refresh(vault,draft.id);}})}])}/>}
 <PhotoStorageAdvice/>
 <ReportGalleryControl owner={vault.owner} reportId={draft.id} disabled={busy}/>
 {!session&&pendingCount>0&&<Line muted>To sync, reconnect and sign in to the same account, then reopen this draft and tap Sync photos.</Line>}<Action label={busy?"Saving…":"Retry saving notes"} disabled={busy||!changed} onPress={()=>void run(save)}/><Action label="Back to offline drafts" disabled={busy||changed} onPress={()=>{showDraft(null);setRoomId(null);setPhotoItem(null);resetCamera();}}/></Panel>
 {!room&&photoActions}
 {!room&&draft.rooms.map(r=><Panel key={r.id}><Line>{r.name}</Line><Line muted>{r.items.length} items · {r.completed?"Completed":"In progress"}</Line><Action label="Open room" disabled={busy} onPress={()=>{resetCamera();setPhotoItem(null);setRoomId(r.id);}}/></Panel>)}
 {room&&<><Panel><Line>{room.name}</Line><Action kind="quiet" label="Select room overview photos" disabled={busy} onPress={()=>destination(null)}/>{chips("Room condition",conditions,room.condition,v=>updateRoom({condition:v}))}{chips("Room cleanliness",cleanliness,room.cleanliness,v=>updateRoom({cleanliness:v}))}<FocusInput accessibilityLabel="Room notes" editable={!busy} multiline maxLength={4000} style={field} placeholder="Room notes" placeholderTextColor={c.mutedForeground} value={room.notes} onChangeText={notes=>updateRoom({notes})}/><Action label={room.completed?"Mark incomplete":"Mark room complete"} disabled={busy} onPress={()=>updateRoom({completed:!room.completed})}/></Panel>
 {photoActions}
 {room.items.map(i=><Panel key={i.id}><Line>{i.name}</Line><Action kind="quiet" label={photoItem===i.id?"Selected photo item":"Select this item for photos"} disabled={busy} onPress={()=>destination(i.id)}/>{chips("Condition",conditions,i.condition,v=>updateItem(i.id,{condition:v}))}{chips("Cleanliness",cleanliness,i.cleanliness,v=>updateItem(i.id,{cleanliness:v}))}<FocusInput accessibilityLabel={i.name+" description"} editable={!busy} multiline maxLength={4000} style={field} placeholder="Description" placeholderTextColor={c.mutedForeground} value={i.description} onChangeText={description=>updateItem(i.id,{description})}/><FocusInput accessibilityLabel={i.name+" observations"} editable={!busy} multiline maxLength={4000} style={field} placeholder="Observations" placeholderTextColor={c.mutedForeground} value={i.notes} onChangeText={notes=>updateItem(i.id,{notes})}/></Panel>)}
 <Action label="Retry saving notes" disabled={busy||!changed} onPress={()=>void run(save)}/><Action label="Back to rooms" disabled={busy||changed} onPress={()=>{resetCamera();setPhotoItem(null);setRoomId(null);}}/></>}
 </>}
 </>}
 {error&&<Text accessibilityRole="alert" style={{color:c.destructive}}>{error}</Text>}{message&&<Line>{message}</Line>}
 <Line muted>Sync photos before finalising the online report. Offline notes do not sync; create new reports, sign and deliver PDFs online. Do not uninstall or clear app data while photos are waiting.</Line><Action label="Close offline workspace" disabled={busy||changed} onPress={()=>router.back()}/></Screen>;
}
