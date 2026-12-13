import {PhotoPlacementCard,PhotoAssessmentSheet} from "@/components/place-and-assess";
import {assessmentPatch,mergePhotoAssessment,readPhotoAssessment,type AssessmentChange,type AssessmentSubject,type PhotoAssessment} from "@/lib/photo-assessment";
import {GuruPhonePhotoPilot} from "@/components/guru-phone-photo-pilot";
import {guruPhonePilotEnabled} from "@/lib/guru-phone-model";
import {ReportGalleryControl} from "@/components/report-gallery-control";
import {copyReportPhotoToGallery} from "@/lib/report-gallery";
import {downloadDraft,enableVault,type DraftRow,type LocalDraft} from "@/lib/offline";
import {queueOfflinePhoto} from "@/lib/offline-photos";
import {PhotoStorageAdvice,assertPhotoWriteSpace} from "@/components/photo-storage-advice";
import {useEffect,useRef,useState} from "react";
import {type CameraView,useCameraPermissions} from "expo-camera";
import {PinchCamera} from "@/components/pinch-camera";
import {ITEM_PHOTO_LIMIT,MOBILE_PHOTO_BATCH_LIMIT} from "../../web/src/api/lib/evidence-photo-limits";
import {Alert,Image,Pressable,ScrollView,Text,View} from "react-native";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import {File} from "expo-file-system";
import {fetch as nativeFetch} from "expo/fetch";
import {manipulateAsync,SaveFormat} from "expo-image-manipulator";
import {client} from "@/lib/api";
import {Screen,Action,Line,Panel,Progress} from "@/components/mobile-ui";
import {Field,useWork} from "@/components/editor-ui";
import {useColors} from "@/hooks/use-colors";
import {uploadWithRetry,orderedPhotoPipeline} from "@/lib/photo-upload";
import {classifyPhoto,guruVisionAvailable,compareWithConfirmed,rankReferences,referenceStatus,learnReference} from "@/lib/guru-vision";
import {sessionUserId,useSession} from "@/lib/session";
import {sortRoomPhoto,referenceKeys,referenceClassNames,visualChoices,chooseReference,type ReferenceChoice,type RankedPhotoItem,type VisionLabel} from "@/lib/guru-photo-match";

type PendingPhoto={uri:string;id:string;caption:string;width?:number;owned?:boolean;assignment?:string|null;suggestion?:string;recommendation?:{id:string|null;name:string};analysisStatus?:"matched"|"unmatched"|"failed"|"manual";candidates?:RankedPhotoItem[];labels?:VisionLabel[];visualCandidates?:ReferenceChoice[];learned?:boolean};
export default function Capture(){
 const params=useLocalSearchParams<{reportId?:string;propertyId?:string;roomId?:string;itemId?:string;meterId?:string;keyId?:string;alarmId?:string;source?:"camera"|"library"|"review";guru?:string}>();
 const router=useRouter();const cache=useQueryClient();const c=useColors();const scope=useSession()?.userId;const [permission,request]=useCameraPermissions();const camera=useRef<CameraView>(null);
 const [pending,P]=useState<PendingPhoto[]>([]);const [mode,M]=useState<"camera"|"review">(params.source==="library"||params.source==="review"?"review":"camera");const [ready,R]=useState(false);const [active,A]=useState<string|null>(null);const [uploaded,U]=useState(0);const [uploading,B]=useState(false);const [uploadProgress,setUploadProgress]=useState({done:0,total:0});const work=useWork();
 const {propertyId,reportId,roomId,itemId,meterId,keyId,alarmId}=params;
 const guru=params.guru==="1"&&!!reportId&&!!roomId&&!itemId&&!propertyId&&!meterId&&!keyId&&!alarmId;
 const cap=propertyId?1:guru?80:itemId?ITEM_PHOTO_LIMIT:MOBILE_PHOTO_BATCH_LIMIT;
 const [pinching,setPinching]=useState(false);
 const roomQuery=useQuery({queryKey:["guru-room",reportId],queryFn:()=>client.reports.get({id:reportId!}),enabled:guru});
 const targetRoom=roomQuery.data?.rooms.find(r=>r.id===roomId);
 const roomItems=targetRoom?.items??[];
 const assessPilot=guru&&guruPhonePilotEnabled;
 const [assessment,setAssessment]=useState<{photoId:string;subject:AssessmentSubject;prior?:PendingPhoto}|null>(null);
 const [roomEdits,setRoomEdits]=useState<Map<string|null,AssessmentChange>>(()=>new Map());
 const [lastPlacement,setLastPlacement]=useState<PendingPhoto|null>(null);
 const refStatus=useQuery({queryKey:["guru-reference-library",scope],queryFn:()=>referenceStatus(scope!),enabled:!!scope&&guru&&guruVisionAvailable,staleTime:0});
 const [analysing,setAnalysing]=useState(0);
 const [analysisMessage,setAnalysisMessage]=useState("");
 const [photoView,setPhotoView]=useState<"waiting"|"review"|"assigned">("waiting");
 const [showAllItems,setShowAllItems]=useState(false);
 const itemCount=(id:string)=>(roomQuery.data?.photos.filter(p=>p.itemId===id).length??0);
 const assign=(id:string,target:string|null)=>{if(target&&itemCount(target)+pending.filter(p=>p.id!==id&&p.assignment===target).length>=ITEM_PHOTO_LIMIT){Alert.alert("Item photo limit","Choose another item or keep this as a room overview.");return;}P(old=>old.map(p=>p.id===id?{...p,assignment:target,suggestion:undefined,analysisStatus:"manual",learned:p.assignment===target?p.learned:false}:p));};
 const analyse=()=>void work.run(async()=>{
   if(!targetRoom||roomQuery.data?.report.lockedAt)throw Error("An editable room is required.");
   if(!guruVisionAvailable){setAnalysisMessage("Recognition is not available on this device. Assign photos manually.");return;}
   const batch=pending.filter(p=>p.assignment===undefined&&!p.analysisStatus);
   if(!batch.length)return;
   R(false);M("review");setPhotoView("waiting");setAnalysisMessage("");
   const used=new Map(roomItems.map(i=>[i.id,itemCount(i.id)+pending.filter(p=>p.assignment===i.id).length]));
   let matched=0,failed=0;
   try{for(let i=0;i<batch.length;i++){
     setAnalysing(i+1);
     const photo=batch[i];A(photo.id);
     const analysisFiles=new Set<string>();
     try{
       const image=await manipulateAsync(photo.uri,[{resize:{width:Math.min(photo.width||1024,1024)}}],{compress:.85,format:SaveFormat.JPEG});
       analysisFiles.add(image.uri);
       const labels:VisionLabel[]=(await classifyPhoto(image.uri)).map(l=>({...l,view:"full"}));
       // The intact frame supplies context. Crops help identify details or conflicting evidence.
       if(image.width>=160&&image.height>=160){
         for(const [view,fraction] of [["centre",.60],["detail",.40]] as const){
           try{
             const width=Math.floor(image.width*fraction),height=Math.floor(image.height*fraction);
             const crop=await manipulateAsync(image.uri,[{crop:{originX:Math.floor((image.width-width)/2),originY:Math.floor((image.height-height)/2),width,height}}],{compress:.90,format:SaveFormat.JPEG});
             analysisFiles.add(crop.uri);
             labels.push(...(await classifyPhoto(crop.uri)).map(l=>({...l,view})));
           }catch{/* Do not substitute background recognition for missing focal evidence. */}
         }
       }
       const {match:semantic,candidates:ranked}=sortRoomPhoto(labels,roomItems);
       const hits=scope?await rankReferences(image.uri,scope).catch(()=>[]):[];
       const visualCandidates=visualChoices(hits,roomItems).slice(0,4);
       const visual=chooseReference(hits,roomItems,semantic);
       const conflict=!!hits[0]?.eligible&&!visual;
       const result=visual??(!conflict?semantic:null);
       const candidates=ranked.slice(0,5);
       if(result&&(result.id===null||(used.get(result.id)??0)<ITEM_PHOTO_LIMIT)){if(!assessPilot&&result.id!==null)used.set(result.id,(used.get(result.id)??0)+1);matched++;P(old=>old.map(p=>p.id===photo.id?{...p,assignment:assessPilot?undefined:result.id,recommendation:{id:result.id,name:result.id===null?"Room overview":roomItems.find(i=>i.id===result.id)?.name??result.label},suggestion:(visual?"Visual reference match: ":"Photo match: ")+result.label,analysisStatus:"matched",candidates,labels,visualCandidates}:p));}
       else P(old=>old.map(p=>p.id===photo.id?{...p,analysisStatus:"unmatched",candidates,labels,visualCandidates,suggestion:result?`Suggested item already has ${ITEM_PHOTO_LIMIT} photos. Choose another destination.`:"No reliable item match. Choose a destination."}:p));
     }catch{failed++;P(old=>old.map(p=>p.id===photo.id?{...p,analysisStatus:"failed",suggestion:"Recognition failed. Retry or choose a destination."}:p));}
     finally{for(const uri of analysisFiles)if(uri!==photo.uri)try{new File(uri).delete();}catch{}}
   }}finally{setAnalysing(0);setPhotoView(assessPilot||batch.length>matched?"review":"assigned");setAnalysisMessage(matched+" suggested · "+(batch.length-matched)+" without a suggestion"+(failed?" ("+failed+" could not be analysed)":"")+". Confirm the assignments before uploading.");}
 });
 const similarTo=async(photo:PendingPhoto)=>{const refs=pending.filter(p=>p.id!==photo.id&&p.analysisStatus==="manual"&&typeof p.assignment==="string").slice(-12);if(!refs.length){Alert.alert("No confirmed reference yet","Manually assign a photograph to an item first.");return;}await work.run(async()=>{const result=await compareWithConfirmed(photo.uri,refs.map(p=>({uri:p.uri,itemId:p.assignment!})));if(!result){setAnalysisMessage("No close reference found. Choose an item manually.");return;}const name=roomItems.find(i=>i.id===result.itemId)?.name;if(!name)return;P(old=>old.map(p=>p.id===photo.id?{...p,recommendation:{id:result.itemId,name},suggestion:"Similar to your confirmed "+name+" photo — check before assigning.",candidates:[{id:result.itemId,name,score:0,label:"Clerk-confirmed reference",direct:false},...(p.candidates??[]).filter(c=>c.id!==result.itemId)].slice(0,5)}:p));});};
 const teach=(photo:PendingPhoto)=>{if(!scope||photo.assignment===undefined)return;const dest=roomItems.find(i=>i.id===photo.assignment);const keys=photo.assignment===null?["overview"]:dest?referenceKeys(dest.name):[];if(!keys.length){Alert.alert("No reference category","This custom item does not yet have a supported visual category.");return;}const run=(category:string)=>void work.run(async()=>{await learnReference(photo.uri,category,scope);P(old=>old.map(p=>p.id===photo.id?{...p,learned:true}:p));void cache.invalidateQueries({queryKey:["guru-reference-library",scope]});});Alert.alert("Teach Guru this photo?","Only teach the actual intended subject. Visual features are saved privately on this device, not the original photo.",[...keys.slice(0,4).map(k=>({text:referenceClassNames[k],onPress:()=>run(k)})),{text:"Cancel",style:"cancel"}]);};
 const waiting=pending.filter(p=>p.assignment===undefined&&!p.analysisStatus);
 const needsReview=pending.filter(p=>p.assignment===undefined&&!!p.analysisStatus);
 const assigned=pending.filter(p=>p.assignment!==undefined);
 const unresolved=waiting.length+needsReview.length;
 const visible=guru?(photoView==="waiting"?waiting:photoView==="review"?needsReview:assigned):pending;
 const countQuery=useQuery({queryKey:["item-photo-count",reportId,itemId],queryFn:()=>client.photos.list({reportId:reportId!,itemId:itemId!,limit:ITEM_PHOTO_LIMIT}),enabled:!!reportId&&!!itemId,staleTime:0});
 const initialCount=useRef<number|null>(null);
 if(itemId&&initialCount.current===null&&countQuery.data&&!countQuery.isFetching)initialCount.current=countQuery.data.photos.length;
 const countReady=guru?!!targetRoom&&!roomQuery.isFetching&&!roomQuery.data?.report.lockedAt:!itemId||initialCount.current!==null;
 const existing=initialCount.current??0;
 const remaining=Math.max(0,cap-existing-uploaded-pending.length);
 const selected=visible.find(p=>p.id===active)??visible[0];
 const refresh=()=>{if(propertyId)void cache.invalidateQueries({queryKey:["property",propertyId]});else if(reportId){void cache.invalidateQueries({queryKey:["inspection",reportId]});void cache.invalidateQueries({queryKey:["guru-room",reportId],refetchType:"none"});void cache.invalidateQueries({queryKey:["item-photo-count",reportId],refetchType:"none"});void cache.invalidateQueries({refetchType:"none",predicate:q=>["reports","dashboard","delivery"].includes(String(q.queryKey[0]))});}};
 const back=()=>{if(work.busy)return;if(pending.length||roomEdits.size)Alert.alert("Discard unsaved work?","Photographs and assessments already saved online will remain in the report.",[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:()=>{refresh();router.back();}}]);else{refresh();router.back();}};
 const add=(photos:PendingPhoto[])=>{P(old=>[...old,...photos.slice(0,Math.max(0,cap-existing-uploaded-old.length))]);if(guru)setPhotoView("waiting");A(photos[0]?.id??null);};
 const addGuruPhoneSuggestion=async(image:ImagePicker.ImagePickerAsset,itemId:string|null)=>{
  if(!countReady||!targetRoom||remaining<1||work.busy||uploading)throw Error("Open an editable room with free photo slots.");
  if(itemId!==null&&!roomItems.some(item=>item.id===itemId))throw Error("This item is no longer in the room.");
  if(itemId!==null&&(roomQuery.data?.photos.filter(photo=>photo.itemId===itemId).length??0)+pending.filter(photo=>photo.assignment===itemId).length>=ITEM_PHOTO_LIMIT)
   throw Error("This item has reached its photo limit. Choose another destination.");
  const photo:PendingPhoto={uri:image.uri,id:Crypto.randomUUID(),caption:"",width:image.width,assignment:itemId,analysisStatus:"manual"};
  add([photo]);setPhotoView("assigned");R(false);M("review");if(assessPilot)showAssessment(photo.id,itemId,{...photo,assignment:undefined,analysisStatus:undefined});
 };
 const showAssessment=(photoId:string,target:string|null,prior?:PendingPhoto)=>{
  const source=target===null?targetRoom:roomItems.find(i=>i.id===target);
  if(!source)return;
  setAssessment({photoId,subject:{id:target,name:target===null?"Room overview":source.name,base:roomEdits.get(target)?.after??readPhotoAssessment(source)},prior});
 };
 const placePhoto=(photo:PendingPhoto,target:string|null)=>{
  if(work.busy||roomQuery.data?.report.lockedAt||!targetRoom)return;
  if(target!==null&&!roomItems.some(i=>i.id===target))return;
  if(target&&itemCount(target)+pending.filter(p=>p.id!==photo.id&&p.assignment===target).length>=ITEM_PHOTO_LIMIT){Alert.alert("Item photo limit","Choose another room item.");return;}
  assign(photo.id,target);A(photo.id);setPhotoView("assigned");setLastPlacement(photo);
  showAssessment(photo.id,target,photo);
 };
 const nextPhoto=()=>{
  const next=pending.find(p=>p.id!==assessment?.photoId&&p.assignment===undefined);
  setAssessment(null);
  if(next){A(next.id);setPhotoView(next.analysisStatus?"review":"waiting");}
 };
 const saveAssessment=(after:PhotoAssessment)=>{
  if(!assessment)return;
  const {id,base}=assessment.subject;
  setRoomEdits(old=>{
   const previous=old.get(id);const before=previous?.before??base;
   const next=new Map(old);
   if(!Object.keys(assessmentPatch(before,after)).length)next.delete(id);
   else next.set(id,{before,after});
   return next;
  });
  nextPhoto();
 };
 const undoPlacement=(prior:PendingPhoto)=>{
  P(old=>old.map(photo=>photo.id===prior.id?prior:photo));
  setLastPlacement(null);setAssessment(null);A(prior.id);
  setPhotoView(prior.assignment!==undefined?"assigned":prior.analysisStatus?"review":"waiting");
 };
 const pick=()=>void work.run(async()=>{if(!countReady||remaining<1)return;assertPhotoWriteSpace();const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsMultipleSelection:remaining>1,selectionLimit:remaining,quality:1});if(result.canceled)return;add(result.assets.slice(0,remaining).map(a=>({uri:a.uri,id:Crypto.randomUUID(),caption:"",width:a.width})));R(false);M("review");});
 const openedLibrary=useRef(false);
 useEffect(()=>{if(params.source==="library"&&countReady&&remaining>0&&!openedLibrary.current){openedLibrary.current=true;pick();}},[params.source,countReady,remaining]);
 const snap=()=>void work.run(async()=>{if(!ready||remaining<1)return;assertPhotoWriteSpace();const photo=await camera.current?.takePictureAsync({quality:.9});if(!photo)throw Error("Camera did not return a photograph.");add([{uri:photo.uri,id:Crypto.randomUUID(),caption:"",width:photo.width,owned:true}]);if(remaining===1){R(false);M("review");}});
 const account=useQuery({queryKey:["photo-backup-account",scope],queryFn:()=>client.account.me(),enabled:!!scope&&!!reportId&&!propertyId&&!meterId&&!keyId&&!alarmId});
 const canSaveOnPhone=!!(scope&&account.data?.id===scope&&!account.data.disabled&&["clerk","admin"].includes(account.data.role)&&reportId&&!propertyId&&!meterId&&!keyId&&!alarmId);
 const saveOnPhone=()=>void work.run(async()=>{
  if(!scope||!reportId||!canSaveOnPhone||!pending.length||(guru&&unresolved))return;
  assertPhotoWriteSpace();
  const vault=await enableVault(scope);
  let galleryFailures=0;
  const guard=()=>{if(sessionUserId()!==vault.owner)throw Error("The signed-in account changed. Open the offline workspace with the original account.");};
  try{
   guard();
   const existing=await vault.db.getFirstAsync<DraftRow>("SELECT id,payload,dirty,savedAt FROM drafts WHERE id=? AND owner=?",reportId,vault.owner);
   const draft:LocalDraft=existing?.dirty?JSON.parse(existing.payload):await downloadDraft(vault,reportId);
   for(const photo of pending){
    guard();
    if((await queueOfflinePhoto(vault,draft,{roomId:roomId??null,itemId:(guru?photo.assignment:itemId)??null},{uri:photo.uri,width:photo.width},photo.caption,"offline-"+photo.id))==="failed")galleryFailures++;
    if(photo.owned)try{new File(photo.uri).delete();}catch{/* Camera cache may already have been cleared. */}
    P(old=>old.filter(p=>p.id!==photo.id));U(v=>v+1);
   }
  }finally{await vault.db.closeAsync();}
  const openSaved=()=>router.replace({pathname:"/offline",params:{reportId,openSaved:"1"}});
  if(galleryFailures)Alert.alert("Some Photos copies weren’t saved","Your inspection photos are safe in the Offline workspace. Check Photos permission and phone storage.",[{text:"Open Offline workspace",onPress:openSaved}]);
  else openSaved();
 });
 const confirmPhoneSave=()=>Alert.alert("Keep photos on this phone?","Photos will be saved in the encrypted Offline workspace. If you turned on camera roll copies, they will also be copied to this report’s album. They won't appear on the online report until you tap Sync photos. Use this only on a phone you control.",[{text:"Cancel",style:"cancel"},{text:"Save on phone",onPress:saveOnPhone}]);
 const put=async(url:string,uri:string)=>{const file=new File(uri);await uploadWithRetry(()=>nativeFetch(url,{method:"PUT",headers:{"Content-Type":"image/jpeg"},body:file}));};
 const save=()=>void work.run(async()=>{if(!propertyId&&!reportId)throw Error("No photograph destination selected.");if(!pending.length)return;if(guru&&unresolved)throw Error("Review all unassigned photos before uploading.");B(true);R(false);M("review");
 try{
  const batch=[...pending];setUploadProgress({done:0,total:batch.length});
  if(guru){
   const latest=await client.reports.get({id:reportId!});const room=latest.rooms.find(r=>r.id===roomId);
   if(!room||latest.report.lockedAt)throw Error("Room is no longer editable.");
   for(const id of new Set(batch.map(p=>p.assignment).filter((v):v is string=>typeof v==="string"))){
    if(!room.items.some(i=>i.id===id))throw Error("An assigned item was removed. Review the photos again.");
    if(latest.photos.filter(p=>p.itemId===id).length+batch.filter(p=>p.assignment===id).length>ITEM_PHOTO_LIMIT)throw Error(`An item has reached its ${ITEM_PHOTO_LIMIT}-photo limit. Reassign some photos.`);
   }
   if(assessPilot&&roomEdits.size){
    const changes=[...roomEdits].map(([id,change])=>{
     const source=id===null?room:room.items.find(item=>item.id===id);
     const patch=source?mergePhotoAssessment(readPhotoAssessment(source),change):null;
     if(!patch)throw Error("An assessment changed in the report. Review the latest room before saving; no photos were uploaded.");
     return {id,patch};
    }).filter(v=>Object.keys(v.patch).length);
    if(changes.length)await client.inspection.saveRoomBatch({roomId:room.id,room:changes.find(v=>v.id===null)?.patch,items:changes.flatMap(v=>v.id===null?[]:[{id:v.id,...v.patch}])});
    setRoomEdits(new Map());
   }
  }
  let failures=0,galleryFailures=0;
  const removeTemp=(uri:string,original:string)=>{if(uri!==original)try{new File(uri).delete();}catch{}};
  for(let offset=0;offset<batch.length;offset+=20){
   const group=batch.slice(offset,offset+20);
   const destinations=propertyId?[await client.properties.frontPhotoPresign({propertyId,contentType:"image/jpeg"})]:await client.photos.presign({reportId:reportId!,count:group.length,contentType:"image/jpeg"});
   const results=await orderedPhotoPipeline(group,async(photo,index)=>{
     const p=destinations[index];if(!p)throw Error("No upload destination returned.");
     let full:Awaited<ReturnType<typeof manipulateAsync>>|undefined,thumb:Awaited<ReturnType<typeof manipulateAsync>>|undefined;
     try{
      // Preserve the existing evidence resolution and JPEG settings.
      full=await manipulateAsync(photo.uri,[{resize:{width:Math.min(photo.width||1600,1600)}}],{compress:.82,format:SaveFormat.JPEG});
      thumb=await manipulateAsync(full.uri,[{resize:{width:Math.min(full.width,400)}}],{compress:.70,format:SaveFormat.JPEG});
      if(reportId&&!propertyId&&scope&&sessionUserId()===scope&&(await copyReportPhotoToGallery(scope,reportId,photo.id,full.uri))==="failed")galleryFailures++;
      const transferred=await Promise.allSettled([put(p.uploadUrl,full.uri),put(p.thumbUploadUrl,thumb.uri)]);
      const failure=transferred.find(r=>r.status==="rejected");if(failure?.status==="rejected")throw failure.reason;
      return {photo,p,width:full.width,height:full.height};
     }finally{if(full)removeTemp(full.uri,photo.uri);if(thumb)removeTemp(thumb.uri,photo.uri);}
    },async({photo,p,width,height})=>{
      if(propertyId)await client.properties.frontPhotoSet({propertyId,storageKey:p.storageKey,thumbKey:p.thumbKey,width,height});
      else await client.photos.register({reportId:reportId!,roomId,itemId:guru?photo.assignment??null:itemId,meterId,keyId,alarmId,storageKey:p.storageKey,thumbKey:p.thumbKey,contentType:"image/jpeg",width,height,caption:photo.caption,clientId:photo.id});
      P(old=>old.filter(x=>x.id!==photo.id));U(v=>v+1);setUploadProgress(v=>({...v,done:v.done+1}));
    });
    failures+=results.filter(r=>r.status==="rejected").length;
  }
  if(failures)throw Error(failures+" photograph"+(failures===1?"":"s")+" could not be saved. Retry remaining photos; saved photos will not be duplicated."+(galleryFailures?" Some Photos copies could not be saved either.":""));
  if(galleryFailures)Alert.alert("Some Photos copies weren’t saved","The report photos uploaded. Check Photos permission and phone storage.",[{text:"Back to report",onPress:()=>router.back()}]);else router.back();
 }finally{B(false);refresh();}
 });
 return <Screen compact scrollEnabled={!pinching} title={guru?"Guru photo sorting":propertyId?"Property cover photograph":"Photograph evidence"} subtitle={guru?"Capture or import up to 80 room photos":itemId?`Up to ${ITEM_PHOTO_LIMIT} photos per item`:propertyId?"One cover photograph":`Capture or import up to ${MOBILE_PHOTO_BATCH_LIMIT} photos at a time`}>
 <PhotoStorageAdvice/>
 {scope&&reportId&&!propertyId&&<ReportGalleryControl owner={scope} reportId={reportId} disabled={work.busy}/>} 
 <Action kind="quiet" icon="chevron-back" label="Back" disabled={work.busy} onPress={back}/>
 {work.error&&<Panel><Line>{work.error}</Line><Line muted>Photos already saved are kept. Retry the remaining photos.</Line></Panel>}
 {guru&&<Panel><Line>Guru checks the whole photo and uses close-up details to check its suggestion. Review each placement before saving.</Line><Line muted>{refStatus.data?.references||refStatus.data?.learned?((refStatus.data.references+refStatus.data.learned)+" private visual references available"):"No visual library imported. Open Guru to import the report reference pack."}</Line>{roomQuery.isError&&<Action label="Retry loading room" onPress={()=>void roomQuery.refetch()}/>}</Panel>}
 {(itemId||guru)&&!countReady?<Panel><Line>{guru?(roomQuery.isError?"Unable to load room.":roomQuery.data?.report.lockedAt?"Report is signed and locked.":"Loading room items…"):countQuery.isError?"Unable to check existing photographs.":"Checking existing photographs…"}</Line>{countQuery.isError&&<Action label="Retry" onPress={()=>void countQuery.refetch()}/>}</Panel>:<>
 <Panel><Progress value={existing+uploaded+pending.length} total={cap}/><Line muted>{existing+uploaded} saved · {guru?assigned.length+" ready to upload":pending.length+" ready to upload"} · {remaining} slots remaining</Line></Panel>
 {guru&&guruPhonePilotEnabled&&targetRoom&&mode!=="camera"&&<GuruPhonePhotoPilot key={reportId+":"+targetRoom.id} room={targetRoom.name} items={roomItems} disabled={work.busy||uploading||remaining===0} placement="online" onConfirm={addGuruPhoneSuggestion}/>}
 <View style={{flexDirection:"row",gap:8}}>
 <View style={{flex:1}}><Action kind={mode==="camera"?"primary":"secondary"} icon="camera-outline" label="Camera" disabled={work.busy||remaining===0} onPress={()=>{if(mode!=="camera"){R(false);M("camera");}}}/></View>
 <View style={{flex:1}}><Action kind="secondary" icon="images-outline" label="Choose photos" disabled={work.busy||remaining===0} onPress={pick}/></View>
 </View>
 {mode==="camera"&&remaining>0&&!uploading&&(!permission?.granted?<Action label="Enable camera" onPress={()=>void request()}/>:<>
 <PinchCamera cameraRef={camera} height={340} onReady={()=>R(true)} onPinchChange={setPinching}/>
 <Line muted>Pinch with two fingers to zoom in or out.</Line>
 <Action kind="primary" icon="camera-outline" label={"Take photo ("+(existing+uploaded+pending.length+1)+"/"+cap+")"} disabled={!ready||work.busy} onPress={snap}/>
 </>)}
 {pending.length>0&&<Panel>
 <Line>{pending.length} photograph{pending.length===1?"":"s"} selected</Line>{uploading&&<><Progress value={uploadProgress.done} total={uploadProgress.total}/><Line muted>Uploading and saving photographs…</Line></>}
 {guru&&<>
 <Action icon="sparkles-outline" label={analysing?"Analysing… "+waiting.length+" remaining":"Sort with Guru ("+waiting.length+")"} disabled={work.busy||waiting.length===0} onPress={analyse}/>
 <View style={{flexDirection:"row",gap:6}}>{([{id:"waiting",label:"Awaiting analysis",count:waiting.length},{id:"review",label:"Needs review",count:needsReview.length},{id:"assigned",label:"Assigned",count:assigned.length}] as const).map(t=><Pressable key={t.id} accessibilityRole="button" accessibilityState={{selected:photoView===t.id}} disabled={work.busy} onPress={()=>{setPhotoView(t.id);R(false);M("review");}} style={{flex:1,minHeight:58,padding:6,borderRadius:5,alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:c.border,backgroundColor:photoView===t.id?c.primary:c.card}}><Text style={{fontSize:20,fontWeight:"700",color:photoView===t.id?c.primaryForeground:c.foreground}}>{t.count}</Text><Text style={{fontSize:11,textAlign:"center",color:photoView===t.id?c.primaryForeground:c.foreground}}>{t.label}</Text></Pressable>)}</View>
 {!!analysisMessage&&!analysing&&<Line>{analysisMessage}</Line>}
 {photoView==="waiting"&&!waiting.length&&<Line muted>All photos in the queue have been processed.</Line>}
 {photoView==="review"&&!needsReview.length&&<Line muted>No photos require manual assignment.</Line>}
 {photoView==="assigned"&&!assigned.length&&<Line muted>Assigned photos will appear here after sorting.</Line>}
 {photoView==="review"&&needsReview.some(p=>p.analysisStatus==="failed")&&<Action kind="secondary" label="Retry failed analysis" disabled={work.busy} onPress={()=>{P(old=>old.map(p=>p.analysisStatus==="failed"&&p.assignment===undefined?{...p,analysisStatus:undefined,suggestion:undefined}:p));setPhotoView("waiting");setAnalysisMessage("");}}/>}
 {photoView==="review"&&needsReview.length>0&&<Action kind="quiet" label="Keep unmatched as room overview" disabled={work.busy} onPress={()=>Alert.alert("Keep unmatched photos in the room?","These will be saved as room-level evidence, not linked to an item.",[{text:"Cancel",style:"cancel"},{text:"Keep as overview",onPress:()=>{P(old=>old.map(p=>p.assignment===undefined&&p.analysisStatus?{...p,assignment:null,analysisStatus:"manual",suggestion:undefined}:p));setPhotoView("assigned");}}])}/>}
 </>}
 {(!assessPilot||visible.length>1)&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{visible.map(p=><Pressable key={p.id} disabled={work.busy} accessibilityRole="button" accessibilityLabel={guru?("Review "+(p.assignment===undefined?(p.analysisStatus?"unmatched":"waiting"):"assigned")+" photograph"):"Review photograph"} onPress={()=>{A(p.id);R(false);M("review");}} style={{borderWidth:2,borderColor:selected?.id===p.id?c.primary:"transparent",borderRadius:6}}><Image source={{uri:p.uri}} style={{width:76,height:76,borderRadius:4}}/></Pressable>)}</ScrollView>}
 {mode==="review"&&selected&&assessPilot&&targetRoom&&<PhotoPlacementCard key={selected.id} uri={selected.uri} room={targetRoom.name} position={`Photo ${pending.findIndex(p=>p.id===selected.id)+1} of ${pending.length}`} choices={[{id:null,name:"Room overview"},...roomItems]} suggestions={selected.recommendation?[selected.recommendation]:[]} placed={selected.assignment===undefined?undefined:selected.assignment===null?{id:null,name:"Room overview"}:roomItems.find(i=>i.id===selected.assignment)} disabled={work.busy} undo={lastPlacement?.id===selected.id} onPlace={target=>placePhoto(selected,target)} onAssess={selected.assignment!==undefined?()=>showAssessment(selected.id,selected.assignment??null):undefined} onUndo={()=>{if(lastPlacement)undoPlacement(lastPlacement);}} onCompare={selected.assignment===undefined?()=>void similarTo(selected):undefined} onRemove={()=>{P(old=>old.filter(p=>p.id!==selected.id));setLastPlacement(null);}}/>}
 {mode==="review"&&selected&&!assessPilot&&<><Image source={{uri:selected.uri}} style={{height:260,width:"100%",borderRadius:6}} resizeMode="contain"/>{guru&&<><Line>{selected.assignment===undefined?(selected.analysisStatus?"Needs assignment":"Awaiting analysis"):selected.assignment===null?"Room overview":roomItems.find(i=>i.id===selected.assignment)?.name??"Item no longer available"}</Line>{!!selected.suggestion&&<Line muted>{selected.suggestion}</Line>}{selected.visualCandidates?.length?<><Line>Similar labelled inventory photos</Line>{selected.visualCandidates.map(candidate=><Action key={candidate.id??"overview"} kind="secondary" label={candidate.name+" · visual reference"} disabled={work.busy} onPress={()=>assign(selected.id,candidate.id)}/>)}</>:null}{selected.assignment!==undefined&&selected.analysisStatus==="manual"&&<Action kind="quiet" icon="sparkles-outline" label={selected.learned?"Photo taught to Guru":"Teach Guru this assignment"} disabled={work.busy||!!selected.learned} onPress={()=>teach(selected)}/>} {selected.candidates?.length? <><Line>Guru suggested destinations (check the evidence)</Line>{selected.candidates.map(candidate=><Action key={candidate.id} kind="secondary" label={candidate.name+" · "+candidate.label} disabled={work.busy} onPress={()=>assign(selected.id,candidate.id)}/>)}</>:null}{selected.assignment===undefined&&<Action kind="quiet" label="Compare with my confirmed photos" disabled={work.busy} onPress={()=>void similarTo(selected)}/>}<Action kind="quiet" label={showAllItems?"Hide full item list":"Show all room items"} onPress={()=>setShowAllItems(v=>!v)}/><View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{[{id:null,name:"Room overview"},...(showAllItems||!selected.candidates?.length?roomItems:roomItems.filter(i=>i.id===selected.assignment))].map(i=><Pressable key={i.id??"overview"} disabled={work.busy} accessibilityRole="button" accessibilityState={{selected:selected.assignment===i.id}} onPress={()=>assign(selected.id,i.id)} style={{padding:10,borderRadius:5,borderWidth:1,borderColor:c.border,backgroundColor:selected.assignment===i.id?c.primary:c.card}}><Text style={{color:selected.assignment===i.id?c.primaryForeground:c.foreground}}>{i.name}</Text></Pressable>)}</View></>}{!propertyId&&!work.busy&&<Field label="Caption (optional)" value={selected.caption} onChange={v=>P(old=>old.map(p=>p.id===selected.id?{...p,caption:v.slice(0,300)}:p))}/>}<Action kind="danger" icon="trash-outline" label="Remove selected photograph" disabled={work.busy} onPress={()=>P(old=>old.filter(p=>p.id!==selected.id))}/></>}
 {mode==="camera"&&<Action kind="secondary" label="Review photographs" disabled={work.busy} onPress={()=>{R(false);M("review");}}/>}
 {assessment&&<PhotoAssessmentSheet key={assessment.photoId+":"+assessment.subject.id} name={assessment.subject.name} initial={assessment.subject.base} onSave={saveAssessment} onSkip={nextPhoto} canUndo={!!assessment.prior} onUndo={()=>{if(assessment.prior)undoPlacement(assessment.prior);}}/>}
 {assessPilot&&roomEdits.size>0&&<Line muted>{roomEdits.size} assessment change{roomEdits.size===1?"":"s"} ready to save with this batch.</Line>}
 {guru&&unresolved>0&&<Line muted>{waiting.length} awaiting analysis · {needsReview.length} require manual assignment before uploading.</Line>}
 {canSaveOnPhone&&(!assessPilot||roomEdits.size===0)&&<Action kind="secondary" icon="save-outline" label="Save on this phone first" disabled={work.busy||(guru&&unresolved>0)} onPress={confirmPhoneSave}/>}
 <Action icon="cloud-upload-outline" label={uploading?"Uploading…":(guru?"Confirm & upload ":"Upload ")+pending.length+" photograph"+(pending.length===1?"":"s")} disabled={work.busy||(guru&&unresolved>0)} onPress={save}/>
 </Panel>}
 {remaining===0&&!pending.length&&<Line>Photograph limit reached. Remove an existing photo from the report to add another.</Line>}
 </>}
 </Screen>;
}
