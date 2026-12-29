import {ReportGalleryControl} from "@/components/report-gallery-control";
import {saveCameraShotToGallery} from "@/lib/report-gallery";
import {propertyAlbumAddress} from "@/lib/report-gallery-names";
import {cameraRollWarning} from "@/lib/automatic-photo-save";
import {downloadDraft,enableVault,saveDraft,type DraftRow,type LocalDraft} from "@/lib/offline";
import {queueOfflinePhoto} from "@/lib/offline-photos";
import {originalPhotoHash} from "@/lib/photo-hash";
import {isDuplicatePhoto} from "../../web/src/shared/photo-duplicate";
import {PhotoStorageAdvice,assertPhotoWriteSpace} from "@/components/photo-storage-advice";
import {useEffect,useRef,useState} from "react";
import {PendingPhotoReview,PhotoCropDialog} from "@/components/pending-photo-review";
import {CaptureItemAssessment} from "@/components/capture-item-assessment";
import {adjacentPhoto,type pixelCrop} from "@/lib/photo-review";
import {CONDITIONS,CLEANLINESS} from "../../web/src/api/lib/domain";
import {GuruItemAssessments,type ItemAssessment,type ItemAssessmentEdits} from "@/components/guru-item-assessments";
import {pendingAssessmentItems} from "../../web/src/shared/guru-assessments";
import {type CameraView,useCameraPermissions} from "expo-camera";
import {PinchCamera} from "@/components/pinch-camera";
import {ITEM_PHOTO_LIMIT,MOBILE_PHOTO_BATCH_LIMIT} from "../../web/src/api/lib/evidence-photo-limits";
import {Alert,FlatList,Image,Platform,Pressable,Text,View} from "react-native";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import {File} from "expo-file-system";
import {fetch as nativeFetch} from "expo/fetch";
import {manipulateAsync,SaveFormat} from "expo-image-manipulator";
import {client} from "@/lib/api";
import {Screen,Action,Line,Panel,SteppedProgress} from "@/components/mobile-ui";
import {Field,useWork} from "@/components/editor-ui";
import {useColors} from "@/hooks/use-colors";
import {uploadWithRetry,orderedPhotoPipeline,transferPhotoAndBackup} from "@/lib/photo-upload";
import {classifyPhoto,guruVisionAvailable,compareWithConfirmed,rankReferences,referenceStatus,learnReference} from "@/lib/guru-vision";
import {sessionUserId,useSession} from "@/lib/session";
import {sortRoomPhoto,referenceKeys,referenceClassNames,visualChoices,chooseReference,type ReferenceChoice,type RankedPhotoItem,type VisionLabel} from "@/lib/guru-photo-match";

import {captureTimeFromExif} from "../../web/src/shared/photo-capture-time";

type PendingPhoto={captureTime?:string|null;uri:string;id:string;caption:string;width?:number;owned?:boolean;originalUri?:string;originalWidth?:number;originalOwned?:boolean;assignment?:string|null;suggestion?:string;analysisStatus?:"matched"|"unmatched"|"failed"|"manual";candidates?:RankedPhotoItem[];labels?:VisionLabel[];visualCandidates?:ReferenceChoice[];learned?:boolean};
export default function Capture(){
 const params=useLocalSearchParams<{reportId?:string;propertyId?:string;roomId?:string;itemId?:string;meterId?:string;keyId?:string;alarmId?:string;source?:"camera"|"library"|"review";guru?:string}>();
 const router=useRouter();const cache=useQueryClient();const c=useColors();const scope=useSession()?.userId;const [permission,request]=useCameraPermissions();const camera=useRef<CameraView>(null);
 const [pending,P]=useState<PendingPhoto[]>([]);const [mode,M]=useState<"camera"|"review">(params.source==="library"||params.source==="review"?"review":"camera");const [ready,R]=useState(false);const [active,A]=useState<string|null>(null);const [uploaded,U]=useState(0);const [uploading,B]=useState(false);const [uploadProgress,setUploadProgress]=useState({done:0,total:0});const [uploadFinished,setUploadFinished]=useState(false);const work=useWork();
 const {propertyId,reportId,roomId,itemId,meterId,keyId,alarmId}=params;
 const guru=params.guru==="1"&&!!reportId&&!!roomId&&!itemId&&!propertyId&&!meterId&&!keyId&&!alarmId;
 const cap=propertyId?1:guru?80:itemId?ITEM_PHOTO_LIMIT:MOBILE_PHOTO_BATCH_LIMIT;
 const [pinching,setPinching]=useState(false);
 const [cameraRollNotice,setCameraRollNotice]=useState("");
 const captureAlbumId=reportId??propertyId;
 const albumProperty=useQuery({queryKey:["property",propertyId],queryFn:()=>client.properties.get({id:propertyId!,mobileWorkspace:true}),enabled:Platform.OS==="ios"&&!!scope&&!!propertyId,staleTime:30_000,retry:false});
 const albumReport=useQuery({queryKey:["inspection",reportId],queryFn:()=>client.reports.get({id:reportId!}),enabled:Platform.OS==="ios"&&!!scope&&!propertyId&&!!reportId,staleTime:30_000,retry:false});
 const albumAddress=propertyAlbumAddress(propertyId?albumProperty.data?.property:albumReport.data?.property);
 const roomQuery=useQuery({queryKey:["guru-room",reportId],queryFn:()=>client.reports.get({id:reportId!}),enabled:!!reportId&&!!roomId&&(guru||!!itemId)});
 const targetRoom=roomQuery.data?.rooms.find(r=>r.id===roomId);
 const roomItems=targetRoom?.items??[];
 const refStatus=useQuery({queryKey:["guru-reference-library",scope],queryFn:()=>referenceStatus(scope!),enabled:!!scope&&guru&&guruVisionAvailable,staleTime:0});
 const [analysing,setAnalysing]=useState(0);
 const [analysisMessage,setAnalysisMessage]=useState("");
 const [photoView,setPhotoView]=useState<"waiting"|"review"|"assigned">("waiting");
 const [assessmentEdits,setAssessmentEdits]=useState<ItemAssessmentEdits>({});
 const [assessmentNotice,setAssessmentNotice]=useState("");
 const hasAssessmentEdits=(guru||!!itemId)&&Object.keys(assessmentEdits).length>0;
 const editAssessment=(id:string,patch:Partial<ItemAssessment>)=>{setAssessmentNotice("");setAssessmentEdits(old=>({...old,[id]:{...old[id],...patch}}));};
 const itemCount=(id:string)=>(roomQuery.data?.photos.filter(p=>p.itemId===id).length??0);
 const assign=(id:string,target:string|null)=>{if(target&&itemCount(target)+pending.filter(p=>p.id!==id&&p.assignment===target).length>=ITEM_PHOTO_LIMIT){Alert.alert("Item photo limit","Choose another item or keep this as a room overview.");return;}P(old=>old.map(p=>p.id===id?{...p,assignment:target,suggestion:undefined,analysisStatus:"manual",learned:p.assignment===target?p.learned:false}:p));if(pending.every(p=>p.id===id||p.assignment!==undefined))setPhotoView("assigned");};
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
       if(result&&(result.id===null||(used.get(result.id)??0)<ITEM_PHOTO_LIMIT)){if(result.id!==null)used.set(result.id,(used.get(result.id)??0)+1);matched++;P(old=>old.map(p=>p.id===photo.id?{...p,assignment:result.id,suggestion:(visual?"Visual reference match: ":"Photo match: ")+result.label,analysisStatus:"matched",candidates,labels,visualCandidates}:p));}
       else P(old=>old.map(p=>p.id===photo.id?{...p,analysisStatus:"unmatched",candidates,labels,visualCandidates,suggestion:result?`Suggested item already has ${ITEM_PHOTO_LIMIT} photos. Choose another destination.`:"No reliable item match. Choose a destination."}:p));
     }catch{failed++;P(old=>old.map(p=>p.id===photo.id?{...p,analysisStatus:"failed",suggestion:"Recognition failed. Retry or choose a destination."}:p));}
     finally{for(const uri of analysisFiles)if(uri!==photo.uri)try{new File(uri).delete();}catch{}}
   }}finally{setAnalysing(0);setPhotoView(batch.length>matched?"review":"assigned");setAnalysisMessage(matched+" suggested · "+(batch.length-matched)+" need review"+(failed?" ("+failed+" could not be analysed)":"")+". Confirm the assignments before uploading.");}
 });
 const similarTo=async(photo:PendingPhoto)=>{const refs=pending.filter(p=>p.id!==photo.id&&p.analysisStatus==="manual"&&typeof p.assignment==="string").slice(-12);if(!refs.length){Alert.alert("No confirmed reference yet","Manually assign a photograph to an item first.");return;}await work.run(async()=>{const result=await compareWithConfirmed(photo.uri,refs.map(p=>({uri:p.uri,itemId:p.assignment!})));if(!result){setAnalysisMessage("No close reference found. Choose an item manually.");return;}const name=roomItems.find(i=>i.id===result.itemId)?.name;if(!name)return;P(old=>old.map(p=>p.id===photo.id?{...p,suggestion:"Similar to your confirmed "+name+" photo — check before assigning.",candidates:[{id:result.itemId,name,score:0,label:"Clerk-confirmed reference",direct:false},...(p.candidates??[]).filter(c=>c.id!==result.itemId)].slice(0,5)}:p));});};
 const teach=(photo:PendingPhoto)=>{if(!scope||photo.assignment===undefined)return;const dest=roomItems.find(i=>i.id===photo.assignment);const keys=photo.assignment===null?["overview"]:dest?referenceKeys(dest.name):[];if(!keys.length){Alert.alert("No reference category","This custom item does not yet have a supported visual category.");return;}const run=(category:string)=>void work.run(async()=>{await learnReference(photo.uri,category,scope);P(old=>old.map(p=>p.id===photo.id?{...p,learned:true}:p));void cache.invalidateQueries({queryKey:["guru-reference-library",scope]});});Alert.alert("Teach Guru this photo?","Only teach the actual intended subject. Visual features are saved privately on this device, not the original photo.",[...keys.slice(0,4).map(k=>({text:referenceClassNames[k],onPress:()=>run(k)})),{text:"Cancel",style:"cancel"}]);};
 const waiting=pending.filter(p=>p.assignment===undefined&&!p.analysisStatus);
 const needsReview=pending.filter(p=>p.assignment===undefined&&!!p.analysisStatus);
 const assigned=pending.filter(p=>p.assignment!==undefined);
 const unresolved=waiting.length+needsReview.length;
 const visible=guru?(photoView==="waiting"?waiting:photoView==="review"?needsReview:[...assigned].sort((a,b)=>roomItems.findIndex(i=>i.id===a.assignment)-roomItems.findIndex(i=>i.id===b.assignment))):pending;
 const countQuery=useQuery({queryKey:["item-photo-count",reportId,itemId],queryFn:()=>client.photos.list({reportId:reportId!,itemId:itemId!,limit:ITEM_PHOTO_LIMIT}),enabled:!!reportId&&!!itemId,staleTime:0});
 const initialCount=useRef<number|null>(null);
 if(itemId&&initialCount.current===null&&countQuery.data&&!countQuery.isFetching)initialCount.current=countQuery.data.photos.length;
 const countReady=guru?!!targetRoom&&!roomQuery.isFetching&&!roomQuery.data?.report.lockedAt:!itemId||initialCount.current!==null;
 const existing=initialCount.current??0;
 const remaining=Math.max(0,cap-existing-uploaded-pending.length);
 const selected=visible.find(p=>p.id===active)??visible[0];
 const selectedIndex=selected?visible.findIndex(p=>p.id===selected.id):-1;
 const thumbScroll=useRef<FlatList<PendingPhoto>>(null);
 useEffect(()=>{if(selectedIndex>=0)thumbScroll.current?.scrollToOffset({offset:Math.max(0,(selectedIndex-1)*84),animated:true});},[selectedIndex,photoView]);
 const [cropPhoto,setCropPhoto]=useState<string|null>(null);
 const cropTarget=pending.find(p=>p.id===cropPhoto);
 const stepPhoto=(delta:-1|1)=>{if(!selected||work.busy)return;const next=adjacentPhoto(visible,selected.id,delta);if(next)A(next.id);};
 const discardEdited=(photo:PendingPhoto)=>{if(photo.originalUri&&photo.uri!==photo.originalUri&&photo.owned)try{new File(photo.uri).delete();}catch{}};
 const restorePhoto=(photo:PendingPhoto)=>{if(!photo.originalUri||work.busy)return;discardEdited(photo);P(old=>old.map(p=>p.id===photo.id?{...p,uri:photo.originalUri!,width:photo.originalWidth,owned:photo.originalOwned,originalUri:undefined,originalWidth:undefined,originalOwned:undefined}:p));};
 const transformPhoto=(photo:PendingPhoto,actions:Parameters<typeof manipulateAsync>[1])=>void work.run(async()=>{
  assertPhotoWriteSpace();guardUpload();
  const image=await manipulateAsync(photo.uri,actions,{compress:1,format:SaveFormat.JPEG});
  try{guardUpload();}catch(error){try{new File(image.uri).delete();}catch{}throw error;}
  discardEdited(photo);
  P(old=>old.map(p=>p.id===photo.id?{...p,uri:image.uri,width:image.width,owned:true,originalUri:p.originalUri??p.uri,originalWidth:p.originalUri?p.originalWidth:p.width,originalOwned:p.originalUri?p.originalOwned:p.owned}:p));
 });
 const assessmentTarget=!roomQuery.data?.report.lockedAt?roomItems.find(i=>i.id===(guru?selected?.assignment:itemId)):undefined;
 const captureAssessment=assessmentTarget?{condition:CONDITIONS.find(v=>v===assessmentTarget.condition)??null,cleanliness:CLEANLINESS.find(v=>v===assessmentTarget.cleanliness)??null,notes:assessmentTarget.notes??"",...assessmentEdits[assessmentTarget.id]}:null;
 const [guruAssessmentOpen,setGuruAssessmentOpen]=useState(false);
 const selectedAssessment=assessmentTarget&&captureAssessment?<CaptureItemAssessment key={assessmentTarget.id} name={assessmentTarget.name} value={captureAssessment} disabled={work.busy} onChange={patch=>editAssessment(assessmentTarget.id,patch)}/>:null;
 const refresh=()=>{if(propertyId)void cache.invalidateQueries({queryKey:["property",propertyId]});else if(reportId){void cache.invalidateQueries({queryKey:["inspection",reportId]});void cache.invalidateQueries({queryKey:["guru-room",reportId],refetchType:"none"});void cache.invalidateQueries({queryKey:["item-photo-count",reportId],refetchType:"none"});void cache.invalidateQueries({refetchType:"none",predicate:q=>["reports","dashboard","delivery"].includes(String(q.queryKey[0]))});}};
 const back=()=>{if(work.busy||uploadFinished)return;if(pending.length||hasAssessmentEdits)Alert.alert("Discard unsaved changes?","Uploaded photographs and saved assessments stay in the report. Copies already saved to Photos stay on the phone.",[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:()=>{refresh();router.back();}}]);else{refresh();router.back();}};
 const add=(photos:PendingPhoto[])=>{P(old=>[...old,...photos.slice(0,Math.max(0,cap-existing-uploaded-old.length))]);if(guru)setPhotoView("waiting");A(photos[0]?.id??null);};
 const pick=()=>void work.run(async()=>{if(!countReady||remaining<1)return;assertPhotoWriteSpace();const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsMultipleSelection:remaining>1,selectionLimit:remaining,quality:1,exif:true});if(result.canceled)return;add(result.assets.slice(0,remaining).map(a=>({uri:a.uri,id:Crypto.randomUUID(),caption:"",width:a.width,captureTime:captureTimeFromExif(a.exif)})));R(false);M("review");});
 const openedLibrary=useRef(false);
 useEffect(()=>{if(params.source==="library"&&countReady&&remaining>0&&!openedLibrary.current){openedLibrary.current=true;pick();}},[params.source,countReady,remaining]);
 const snap=()=>void work.run(async()=>{
  if(!ready||remaining<1)return;
  assertPhotoWriteSpace();
  setCameraRollNotice("");
  const shutterTime=new Date().toISOString();
  const photo=await camera.current?.takePictureAsync({quality:.9,exif:true});
  if(!photo)throw Error("Camera did not return a photograph.");
  const id=Crypto.randomUUID();
  if(!scope||sessionUserId()!==scope){try{new File(photo.uri).delete();}catch{}throw Error("Sign in again before taking a photo.");}
  add([{uri:photo.uri,id,caption:"",width:photo.width,owned:true,captureTime:captureTimeFromExif(photo.exif)??shutterTime}]);
  if(remaining===1){R(false);M("review");}
  if(captureAlbumId){
   // A metadata fetch may have finished while the shutter was open.
   const details=propertyId
    ? cache.getQueryData<typeof albumProperty.data>(["property",propertyId])
    : cache.getQueryData<typeof albumReport.data>(["inspection",reportId]);
   setCameraRollNotice(cameraRollWarning(await saveCameraShotToGallery(scope,captureAlbumId,id,photo.uri,()=>sessionUserId()===scope,propertyAlbumAddress(details?.property)||albumAddress)));
  }
 });
 const account=useQuery({queryKey:["photo-backup-account",scope],queryFn:()=>client.account.me(),enabled:!!scope&&!!reportId&&!propertyId&&!meterId&&!keyId&&!alarmId});
 const canSaveOnPhone=!!(scope&&account.data?.id===scope&&!account.data.disabled&&["clerk","admin"].includes(account.data.role)&&reportId&&!propertyId&&!meterId&&!keyId&&!alarmId);
 const saveOnPhone=()=>void work.run(async()=>{
  if(!scope||!reportId||!canSaveOnPhone||(!pending.length&&!hasAssessmentEdits)||(guru&&unresolved))return;
  assertPhotoWriteSpace();
  const vault=await enableVault(scope);
  const guard=()=>{if(sessionUserId()!==vault.owner)throw Error("The signed-in account changed. Open the offline workspace with the original account.");};
  try{
   guard();
   const existing=await vault.db.getFirstAsync<DraftRow>("SELECT id,payload,dirty,savedAt FROM drafts WHERE id=? AND owner=?",reportId,vault.owner);
   const draft:LocalDraft=existing?.dirty?JSON.parse(existing.payload):await downloadDraft(vault,reportId);
   if(hasAssessmentEdits){
    const room=draft.rooms.find(r=>r.id===roomId);
    if(!room||Object.keys(assessmentEdits).some(id=>!room.items.some(i=>i.id===id)))throw Error("An assessed item is no longer in the downloaded room. Save or reopen the correct report.");
    room.items=room.items.map(item=>({...item,...assessmentEdits[item.id]}));
    guard();await saveDraft(vault,draft);
   }
   let duplicates=0;
   for(const photo of pending){
    guard();
    try{await queueOfflinePhoto(vault,draft,{roomId:roomId??null,itemId:(guru?photo.assignment:itemId)??null},{uri:photo.uri,width:photo.width,captureTime:photo.captureTime,originalUri:photo.originalUri},photo.caption,"offline-"+photo.id);}
    catch(error){if(!isDuplicatePhoto(error))throw error;duplicates++;discardEdited(photo);P(old=>old.filter(p=>p.id!==photo.id));continue;}
    if(photo.owned)try{new File(photo.uri).delete();}catch{/* Camera cache may already have been cleared. */}
    P(old=>old.filter(p=>p.id!==photo.id));U(v=>v+1);
   }
   if(duplicates)Alert.alert("Duplicate photos skipped",duplicates+" photograph(s) were already saved to the same item on this phone.");
  }finally{await vault.db.closeAsync();}
  router.replace({pathname:"/offline",params:{reportId,openSaved:"1"}});
 });
 const confirmPhoneSave=()=>Alert.alert("Keep changes on this phone?","Photographs and edited item assessments will be saved in the encrypted Offline workspace. Use its sync actions when you reconnect. Use this only on a phone you control.",[{text:"Cancel",style:"cancel"},{text:"Save on phone",onPress:saveOnPhone}]);
 const guardUpload=()=>{if(!scope||sessionUserId()!==scope)throw Error("Sign in to the account that started this upload, then retry the remaining photographs.");};
 const persistItemAssessments=async()=>{
  if(!hasAssessmentEdits||!reportId||!roomId)return;
  guardUpload();
  const latest=await client.reports.get({id:reportId});
  const room=latest.rooms.find(r=>r.id===roomId);
  if(!room||latest.report.lockedAt||Object.keys(assessmentEdits).some(id=>!room.items.some(i=>i.id===id)))throw Error("An assessed item is no longer editable. Reopen the room before saving.");
  const changes=pendingAssessmentItems(room.items.map(i=>i.id),assessmentEdits);
  guardUpload();await client.inspection.saveRoomBatch({roomId,items:changes});
  guardUpload();
  const updated={...latest,rooms:latest.rooms.map(r=>r.id===roomId?{...r,items:r.items.map(item=>({...item,...assessmentEdits[item.id]}))}:r)};
  cache.setQueryData(["guru-room",reportId],updated);
  cache.setQueryData<typeof latest>(["inspection",reportId],old=>old?{...old,rooms:old.rooms.map(r=>r.id===roomId?{...r,items:r.items.map(item=>({...item,...assessmentEdits[item.id]}))}:r)}:updated);

  setAssessmentEdits({});setAssessmentNotice("Item assessments saved.");refresh();
 };
 const put=async(url:string,uri:string)=>{const file=new File(uri);await uploadWithRetry(()=>{guardUpload();return nativeFetch(url,{method:"PUT",headers:{"Content-Type":"image/jpeg"},body:file});});};
 const save=()=>void work.run(async()=>{if(!propertyId&&!reportId)throw Error("No photograph destination selected.");if(!pending.length)return;if(guru&&unresolved)throw Error("Review all unassigned photos before uploading.");B(true);R(false);M("review");
 try{
  const batch=[...pending];setUploadProgress({done:0,total:batch.length});
  if(guru){const latest=await client.reports.get({id:reportId!});const room=latest.rooms.find(r=>r.id===roomId);if(!room||latest.report.lockedAt)throw Error("Room is no longer editable.");for(const id of new Set(batch.map(p=>p.assignment).filter((v):v is string=>typeof v==="string"))){if(!room.items.some(i=>i.id===id))throw Error("An assigned item was removed. Review the photos again.");if(latest.photos.filter(p=>p.itemId===id).length+batch.filter(p=>p.assignment===id).length>ITEM_PHOTO_LIMIT)throw Error(`An item has reached its ${ITEM_PHOTO_LIMIT}-photo limit. Reassign some photos.`);}}
  await persistItemAssessments();
  let failures=0,duplicates=0;
  const removeTemp=(uri:string,original:string)=>{if(uri!==original)try{new File(uri).delete();}catch{}};
  for(let offset=0;offset<batch.length;offset+=20){
   guardUpload();
   const group=batch.slice(offset,offset+20);
   const destinations=propertyId?[await client.properties.frontPhotoPresign({propertyId,contentType:"image/jpeg"})]:await client.photos.presign({reportId:reportId!,count:group.length,contentType:"image/jpeg"});
   const results=await orderedPhotoPipeline(group,async(photo,index)=>{
     guardUpload();
     const p=destinations[index];if(!p)throw Error("No upload destination returned.");
     let full:Awaited<ReturnType<typeof manipulateAsync>>|undefined,thumb:Awaited<ReturnType<typeof manipulateAsync>>|undefined;
     try{
      // Preserve the existing evidence resolution and JPEG settings.
      full=await manipulateAsync(photo.uri,[{resize:{width:Math.min(photo.width||1600,1600)}}],{compress:.82,format:SaveFormat.JPEG});
      thumb=await manipulateAsync(full.uri,[{resize:{width:Math.min(full.width,400)}}],{compress:.70,format:SaveFormat.JPEG});
      const fullUri=full.uri,thumbUri=thumb.uri;
      const sourceHash=(!propertyId&&(guru?photo.assignment:itemId))?await originalPhotoHash(photo.originalUri??photo.uri):null;
      await transferPhotoAndBackup(()=>put(p.uploadUrl,fullUri),()=>put(p.thumbUploadUrl,thumbUri));
      return {photo,p,width:full.width,height:full.height,sourceHash};
     }finally{if(full)removeTemp(full.uri,photo.uri);if(thumb)removeTemp(thumb.uri,photo.uri);}
    },async({photo,p,width,height,sourceHash})=>{
      guardUpload();
      if(propertyId)await client.properties.frontPhotoSet({propertyId,storageKey:p.storageKey,thumbKey:p.thumbKey,width,height});
      else try{await client.photos.register({reportId:reportId!,roomId,itemId:guru?photo.assignment??null:itemId,meterId,keyId,alarmId,storageKey:p.storageKey,thumbKey:p.thumbKey,contentType:"image/jpeg",width,height,caption:photo.caption,captureTime:photo.captureTime??null,clientId:photo.id,sourceHash});}catch(error){
        if(!isDuplicatePhoto(error))throw error;
        // Server confirmed existing exact evidence; skip this pending copy, never delete its original or report photo.
        duplicates++;discardEdited(photo);P(old=>old.filter(x=>x.id!==photo.id));setUploadProgress(v=>({...v,done:v.done+1}));return;
      }
      discardEdited(photo);P(old=>old.filter(x=>x.id!==photo.id));U(v=>v+1);setUploadProgress(v=>({...v,done:v.done+1}));
    });
    failures+=results.filter(r=>r.status==="rejected").length;
  }
  if(duplicates)Alert.alert("Duplicate photos skipped",duplicates+" photograph"+(duplicates===1?" was":"s were")+" already attached to the same item. Existing photographs and copies on your phone were kept.");
  if(failures)throw Error(failures+" photograph"+(failures===1?"":"s")+" could not be saved. Retry remaining photos; saved photos will not be duplicated.");
  setUploadFinished(true);
 }finally{B(false);refresh();}
 });
 const assessmentPanel=guru&&targetRoom&&!uploadFinished?<Panel><GuruItemAssessments roomName={targetRoom.name} items={roomItems} edits={assessmentEdits} savedCount={itemCount} selectedCount={id=>pending.filter(p=>p.assignment===id).length} disabled={work.busy} onEdit={editAssessment}/>
 {!!assessmentNotice&&<Line>{assessmentNotice}</Line>}
 <Action kind="secondary" icon="save-outline" label="Save item assessments" disabled={work.busy||!hasAssessmentEdits} onPress={()=>void work.run(persistItemAssessments)}/>
 {!pending.length&&canSaveOnPhone&&hasAssessmentEdits&&<Action kind="secondary" label="Save assessments on this phone" disabled={work.busy} onPress={confirmPhoneSave}/>}
 <Line muted>Confirm &amp; upload saves edited assessments too.</Line></Panel>:null;
 return <Screen compact scrollEnabled={!pinching} title={guru?"Guru photo sorting":propertyId?"Property cover photograph":"Photograph evidence"} subtitle={guru?"Capture or import up to 80 room photos":itemId?`Up to ${ITEM_PHOTO_LIMIT} photos per item`:propertyId?"One cover photograph":`Capture or import up to ${MOBILE_PHOTO_BATCH_LIMIT} photos at a time`}>
 <PhotoStorageAdvice/>
 {scope&&captureAlbumId&&<ReportGalleryControl owner={scope} reportId={captureAlbumId} address={albumAddress} disabled={work.busy}/>}
 {!!cameraRollNotice&&<Line>{cameraRollNotice}</Line>} 
 <Action kind="quiet" icon="chevron-back" label="Back" disabled={work.busy||uploadFinished} onPress={back}/>
 {work.error&&<Panel><Line>{work.error}</Line><Line muted>Photos already saved are kept. Retry the remaining photos.</Line></Panel>}
 {guru&&<Panel><Line>Guru checks the whole photo and uses close-up details to check its suggestion. Review each placement before saving.</Line><Line muted>{refStatus.data?.references||refStatus.data?.learned?((refStatus.data.references+refStatus.data.learned)+" private visual references available"):"No visual library imported. Open Guru to import the report reference pack."}</Line>{roomQuery.isError&&<Action label="Retry loading room" onPress={()=>void roomQuery.refetch()}/>}</Panel>}
 {(itemId||guru)&&!countReady?<Panel><Line>{guru?(roomQuery.isError?"Unable to load room.":roomQuery.data?.report.lockedAt?"Report is signed and locked.":"Loading room items…"):countQuery.isError?"Unable to check existing photographs.":"Checking existing photographs…"}</Line>{countQuery.isError&&<Action label="Retry" onPress={()=>void countQuery.refetch()}/>}</Panel>:<>
 <Panel><SteppedProgress label="Photo capacity" value={existing+uploaded+pending.length} total={cap}/><Line muted>{existing+uploaded} saved · {guru?assigned.length+" ready to upload":pending.length+" ready to upload"} · {remaining} slots remaining</Line></Panel>
 <View style={{flexDirection:"row",gap:8}}>
 <View style={{flex:1}}><Action kind={mode==="camera"?"primary":"secondary"} icon="camera-outline" label="Camera" disabled={work.busy||uploadFinished||remaining===0} onPress={()=>{if(mode!=="camera"){R(false);M("camera");}}}/></View>
 <View style={{flex:1}}><Action kind="secondary" icon="images-outline" label="Choose photos" disabled={work.busy||uploadFinished||remaining===0} onPress={pick}/></View>
 </View>
 {mode==="camera"&&remaining>0&&!uploading&&!uploadFinished&&(!permission?.granted?<Action label="Enable camera" onPress={()=>void request()}/>:<>
 <PinchCamera cameraRef={camera} height={340} onReady={()=>R(true)} onPinchChange={setPinching}/>
 <Line muted>Pinch with two fingers to zoom in or out.</Line>
 <Action kind="primary" icon="camera-outline" label={"Take photo ("+(existing+uploaded+pending.length+1)+"/"+cap+")"} disabled={!ready||work.busy} onPress={snap}/>
 </>)}
 {(uploading||uploadFinished)&&<Panel><SteppedProgress label="Photo upload progress" startAtZero value={uploadProgress.done} total={uploadProgress.total} onComplete={uploadFinished?()=>{
  setUploadFinished(false);
  if(sessionUserId()===scope)router.back();
 }:undefined}/><Line muted>{uploadFinished?"Photographs saved.":"Uploading and saving photographs…"}</Line></Panel>}
 {pending.length>0&&<Panel>
 <Line>{pending.length} photograph{pending.length===1?"":"s"} selected</Line>
 {guru&&<>
 <Action icon="sparkles-outline" label={analysing?"Analysing… "+waiting.length+" remaining":"Sort with Guru ("+waiting.length+")"} disabled={work.busy||waiting.length===0} onPress={analyse}/>
 <View style={{borderWidth:1,borderColor:c.border,borderRadius:6,overflow:"hidden"}}>{([{id:"waiting",label:"Awaiting analysis",count:waiting.length},{id:"review",label:"Needs review",count:needsReview.length},{id:"assigned",label:"Assigned by item",count:assigned.length}] as const).map((t,index)=><Pressable key={t.id} accessibilityRole="button" accessibilityState={{selected:photoView===t.id}} disabled={work.busy} onPress={()=>{setPhotoView(t.id);R(false);M("review");}} style={{minHeight:44,paddingHorizontal:10,flexDirection:"row",alignItems:"center",gap:8,borderTopWidth:index?1:0,borderColor:c.border,backgroundColor:photoView===t.id?c.primary:c.card}}><Text style={{fontSize:14,flex:1,fontWeight:"600",color:photoView===t.id?c.primaryForeground:c.foreground}}>{t.label}</Text><Text style={{fontSize:13,fontWeight:"700",color:photoView===t.id?c.primaryForeground:c.mutedForeground}}>{t.count}</Text><Text style={{color:photoView===t.id?c.primaryForeground:c.mutedForeground}}>{photoView===t.id?"✓":"›"}</Text></Pressable>)}</View>
 {!!analysisMessage&&!analysing&&<Line>{analysisMessage}</Line>}
 {photoView==="waiting"&&!waiting.length&&<Line muted>All photos in the queue have been processed.</Line>}
 {photoView==="review"&&!needsReview.length&&<Line muted>No photos require manual assignment.</Line>}
 {photoView==="assigned"&&!assigned.length&&<Line muted>Assigned photos will appear here after sorting.</Line>}
 {photoView==="review"&&needsReview.some(p=>p.analysisStatus==="failed")&&<Action kind="secondary" label="Retry failed analysis" disabled={work.busy} onPress={()=>{P(old=>old.map(p=>p.analysisStatus==="failed"&&p.assignment===undefined?{...p,analysisStatus:undefined,suggestion:undefined}:p));setPhotoView("waiting");setAnalysisMessage("");}}/>}
 {photoView==="review"&&needsReview.length>0&&<Action kind="quiet" label="Keep unmatched as room overview" disabled={work.busy} onPress={()=>Alert.alert("Keep unmatched photos in the room?","These will be saved as room-level evidence, not linked to an item.",[{text:"Cancel",style:"cancel"},{text:"Keep as overview",onPress:()=>{P(old=>old.map(p=>p.assignment===undefined&&p.analysisStatus?{...p,assignment:null,analysisStatus:"manual",suggestion:undefined}:p));setPhotoView("assigned");}}])}/>}
 </>}
 <FlatList ref={thumbScroll} horizontal showsHorizontalScrollIndicator={false} data={visible} keyExtractor={p=>p.id} extraData={selected?.id} initialNumToRender={6} maxToRenderPerBatch={8} windowSize={5} getItemLayout={(_data,index)=>({length:84,offset:index*84,index})} renderItem={({item:p,index})=><Pressable disabled={work.busy} accessibilityRole="button" accessibilityLabel={"Review photograph "+(index+1)} accessibilityState={{selected:selected?.id===p.id}} onPress={()=>{A(p.id);R(false);M("review");}} style={{width:80,height:80,marginRight:4,borderWidth:2,borderColor:selected?.id===p.id?c.primary:"transparent",borderRadius:6}}><Image source={{uri:p.uri}} resizeMethod="resize" style={{width:76,height:76,borderRadius:4}}/></Pressable>}/>

 {mode==="review"&&selected&&<><PendingPhotoReview uri={selected.uri} index={selectedIndex} total={visible.length} disabled={work.busy} onStep={stepPhoto} onRotate={()=>transformPhoto(selected,[{rotate:90}])} onCrop={()=>setCropPhoto(selected.id)} onUndo={selected.originalUri?()=>restorePhoto(selected):undefined}/>
 {guru&&assessmentTarget?<><Action kind="quiet" icon="clipboard-outline" label={guruAssessmentOpen?"Hide item assessment":"Assess "+assessmentTarget.name} disabled={work.busy} onPress={()=>setGuruAssessmentOpen(v=>!v)}/>{guruAssessmentOpen&&selectedAssessment}</>:selectedAssessment}{guru&&<><Line>{selected.assignment===undefined?(selected.analysisStatus?"Needs assignment":"Awaiting analysis"):selected.assignment===null?"Room overview":roomItems.find(i=>i.id===selected.assignment)?.name??"Item no longer available"}</Line>{!!selected.suggestion&&<Line muted>{selected.suggestion}</Line>}{selected.visualCandidates?.length?<><Line>Similar labelled inventory photos</Line>{selected.visualCandidates.map(candidate=><Action key={candidate.id??"overview"} kind="secondary" label={candidate.name+" · visual reference"} disabled={work.busy} onPress={()=>assign(selected.id,candidate.id)}/>)}</>:null}{selected.assignment!==undefined&&selected.analysisStatus==="manual"&&<Action kind="quiet" icon="sparkles-outline" label={selected.learned?"Photo taught to Guru":"Teach Guru this assignment"} disabled={work.busy||!!selected.learned} onPress={()=>teach(selected)}/>} {selected.candidates?.length? <><Line>Guru suggested destinations (check the evidence)</Line>{selected.candidates.map(candidate=><Action key={candidate.id} kind="secondary" label={candidate.name+" · "+candidate.label} disabled={work.busy} onPress={()=>assign(selected.id,candidate.id)}/>)}</>:null}{selected.assignment===undefined&&<Action kind="quiet" label="Compare with my confirmed photos" disabled={work.busy} onPress={()=>void similarTo(selected)}/>}<Text style={{fontWeight:"600",fontSize:13,color:c.foreground}}>Assign to an item</Text><View style={{borderWidth:1,borderColor:c.border,borderRadius:6,overflow:"hidden"}}>{[{id:null,name:"Room overview"},...roomItems].map((i,index)=>{const current=selected.assignment===i.id;const used=i.id?itemCount(i.id)+pending.filter(p=>p.assignment===i.id).length:pending.filter(p=>p.assignment===null).length;return <Pressable key={i.id??"overview"} disabled={work.busy} accessibilityRole="button" accessibilityState={{selected:current}} onPress={()=>assign(selected.id,i.id)} style={{minHeight:46,paddingHorizontal:10,paddingVertical:7,flexDirection:"row",alignItems:"center",gap:8,borderTopWidth:index?1:0,borderColor:c.border,backgroundColor:current?c.primary:c.card}}><Text style={{flex:1,fontSize:13,fontWeight:"600",color:current?c.primaryForeground:c.foreground}}>{i.name}</Text><Text style={{fontSize:12,color:current?c.primaryForeground:c.mutedForeground}}>{used} photo{used===1?"":"s"}</Text><Text style={{color:current?c.primaryForeground:c.mutedForeground}}>{current?"✓":"›"}</Text></Pressable>;})}</View></>}{!propertyId&&!itemId&&!guru&&!work.busy&&<Field label="Caption (optional)" value={selected.caption} onChange={v=>P(old=>old.map(p=>p.id===selected.id?{...p,caption:v.slice(0,300)}:p))}/>}<Action kind="danger" icon="trash-outline" label="Remove selected photograph" disabled={work.busy} onPress={()=>{discardEdited(selected);P(old=>old.filter(p=>p.id!==selected.id));A(visible[selectedIndex+1]?.id??visible[selectedIndex-1]?.id??null);}}/></>}
 {mode==="camera"&&<Action kind="secondary" label="Review photographs" disabled={work.busy} onPress={()=>{R(false);M("review");}}/>}
 {guru&&assessmentPanel}
 {guru&&unresolved>0&&<Line muted>{waiting.length} awaiting analysis · {needsReview.length} require manual assignment before uploading.</Line>}
 {canSaveOnPhone&&<Action kind="secondary" icon="save-outline" label="Save on this phone first" disabled={work.busy||(guru&&unresolved>0)} onPress={confirmPhoneSave}/>}
 <Action icon="cloud-upload-outline" label={uploading?"Uploading…":(guru?"Confirm & upload ":"Upload ")+pending.length+" photograph"+(pending.length===1?"":"s")} disabled={work.busy||(guru&&unresolved>0)} onPress={save}/>
 </Panel>}
 {!pending.length&&assessmentPanel}
 {!guru&&!pending.length&&hasAssessmentEdits&&<Panel>{selectedAssessment}<Action label="Save item assessment" disabled={work.busy} onPress={()=>void work.run(persistItemAssessments)}/>{canSaveOnPhone&&<Action kind="secondary" label="Save assessment on this phone" disabled={work.busy} onPress={confirmPhoneSave}/>}</Panel>}
 {!guru&&!!itemId&&!!pending.length&&!assessmentTarget&&<Panel><Line muted>Item assessment unavailable. Retry loading the item to enter ratings and observations.</Line><Action kind="secondary" label="Retry item" onPress={()=>void roomQuery.refetch()}/></Panel>}
 {cropTarget&&<PhotoCropDialog key={cropTarget.id+cropTarget.uri} uri={cropTarget.uri} onCancel={()=>setCropPhoto(null)} onApply={crop=>{setCropPhoto(null);transformPhoto(cropTarget,[{crop}]);}}/>}
 {remaining===0&&!pending.length&&<Line>Photograph limit reached. Remove an existing photo from the report to add another.</Line>}
 </>}
 </Screen>;
}
