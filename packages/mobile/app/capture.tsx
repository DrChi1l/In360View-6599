import {useEffect,useRef,useState} from "react";
import {CameraView,useCameraPermissions} from "expo-camera";
import {Alert,Image,Pressable,ScrollView,Text,View} from "react-native";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import {File} from "expo-file-system";
import {manipulateAsync,SaveFormat} from "expo-image-manipulator";
import {client} from "@/lib/api";
import {Screen,Action,Line,Panel,Progress} from "@/components/mobile-ui";
import {Field,useWork} from "@/components/editor-ui";

type PendingPhoto={uri:string;id:string;caption:string;width?:number};
export default function Capture(){
 const params=useLocalSearchParams<{reportId?:string;propertyId?:string;roomId?:string;itemId?:string;meterId?:string;keyId?:string;alarmId?:string;source?:"camera"|"library"}>();
 const router=useRouter();const cache=useQueryClient();const [permission,request]=useCameraPermissions();const camera=useRef<CameraView>(null);
 const [pending,P]=useState<PendingPhoto[]>([]);const [mode,M]=useState<"camera"|"review">(params.source==="library"?"review":"camera");const [ready,R]=useState(false);const [active,A]=useState<string|null>(null);const [uploaded,U]=useState(0);const [uploading,B]=useState(false);const work=useWork();
 const {propertyId,reportId,roomId,itemId,meterId,keyId,alarmId}=params;
 const cap=propertyId?1:15;
 const countQuery=useQuery({queryKey:["item-photo-count",reportId,itemId],queryFn:()=>client.photos.list({reportId:reportId!,itemId:itemId!,limit:15}),enabled:!!reportId&&!!itemId,staleTime:0});
 const initialCount=useRef<number|null>(null);
 if(itemId&&initialCount.current===null&&countQuery.data&&!countQuery.isFetching)initialCount.current=countQuery.data.photos.length;
 const countReady=!itemId||initialCount.current!==null;
 const existing=initialCount.current??0;
 const remaining=Math.max(0,cap-existing-uploaded-pending.length);
 const selected=pending.find(p=>p.id===active)??pending[0];
 const refresh=()=>{void cache.invalidateQueries({refetchType:"none"});if(propertyId)void cache.invalidateQueries({queryKey:["property",propertyId]});else if(reportId)void cache.invalidateQueries({queryKey:["inspection",reportId]});};
 const back=()=>{if(work.busy)return;if(pending.length)Alert.alert("Discard unsaved photographs?","Photographs already uploaded will remain in the report.",[{text:"Keep editing",style:"cancel"},{text:"Discard",style:"destructive",onPress:()=>{refresh();router.back();}}]);else{refresh();router.back();}};
 const add=(photos:PendingPhoto[])=>{P(old=>[...old,...photos.slice(0,Math.max(0,cap-existing-uploaded-old.length))]);A(photos[0]?.id??null);};
 const pick=()=>void work.run(async()=>{if(!countReady||remaining<1)return;const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsMultipleSelection:remaining>1,selectionLimit:remaining,quality:1});if(result.canceled)return;add(result.assets.slice(0,remaining).map(a=>({uri:a.uri,id:Crypto.randomUUID(),caption:"",width:a.width})));R(false);M("review");});
 const openedLibrary=useRef(false);
 useEffect(()=>{if(params.source==="library"&&countReady&&remaining>0&&!openedLibrary.current){openedLibrary.current=true;pick();}},[params.source,countReady,remaining]);
 const snap=()=>void work.run(async()=>{if(!ready||remaining<1)return;const photo=await camera.current?.takePictureAsync({quality:.9});if(!photo)throw Error("Camera did not return a photograph.");add([{uri:photo.uri,id:Crypto.randomUUID(),caption:"",width:photo.width}]);if(remaining===1){R(false);M("review");}});
 const put=async(url:string,uri:string)=>{const data=await new File(uri).arrayBuffer();const res=await fetch(url,{method:"PUT",headers:{"Content-Type":"image/jpeg"},body:data});if(!res.ok)throw Error("Photo upload failed: "+res.status);};
 const save=()=>void work.run(async()=>{if(!propertyId&&!reportId)throw Error("No photograph destination selected.");if(!pending.length)return;B(true);R(false);M("review");
 try{
  const batch=[...pending];
  const destinations=propertyId?[await client.properties.frontPhotoPresign({propertyId,contentType:"image/jpeg"})]:await client.photos.presign({reportId:reportId!,count:batch.length,contentType:"image/jpeg"});
  for(let n=0;n<batch.length;n++){
   const photo=batch[n],p=destinations[n];if(!p)throw Error("No upload destination returned.");
   const [full,thumb]=await Promise.all([manipulateAsync(photo.uri,[{resize:{width:Math.min(photo.width||1600,1600)}}],{compress:.82,format:SaveFormat.JPEG}),manipulateAsync(photo.uri,[{resize:{width:Math.min(photo.width||400,400)}}],{compress:.7,format:SaveFormat.JPEG})]);
   await Promise.all([put(p.uploadUrl,full.uri),put(p.thumbUploadUrl,thumb.uri)]);
   if(propertyId)await client.properties.frontPhotoSet({propertyId,storageKey:p.storageKey,thumbKey:p.thumbKey,width:full.width,height:full.height});
   else await client.photos.register({reportId:reportId!,roomId,itemId,meterId,keyId,alarmId,storageKey:p.storageKey,thumbKey:p.thumbKey,contentType:"image/jpeg",width:full.width,height:full.height,caption:photo.caption,clientId:photo.id});
   P(old=>old.filter(x=>x.id!==photo.id));U(v=>v+1);
  }
  refresh();router.back();
 }finally{B(false);refresh();}
 });
 return <Screen compact title={propertyId?"Property cover photograph":"Photograph evidence"} subtitle={itemId?"Up to 15 photos per item":propertyId?"One cover photograph":"Capture or import up to 15 photos at a time"}>
 <Action kind="quiet" icon="chevron-back" label="Back" disabled={work.busy} onPress={back}/>
 {work.error&&<Panel><Line>{work.error}</Line><Line muted>Any successfully saved photos are retained. Retry the remaining photographs.</Line></Panel>}
 {itemId&&!countReady?<Panel><Line>{countQuery.isError?"Unable to check existing photographs.":"Checking existing photographs…"}</Line>{countQuery.isError&&<Action label="Retry" onPress={()=>void countQuery.refetch()}/>}</Panel>:<>
 <Panel><Progress value={existing+uploaded+pending.length} total={cap}/><Line muted>{existing+uploaded} saved · {pending.length} ready to upload · {remaining} slots remaining</Line></Panel>
 <View style={{flexDirection:"row",gap:8}}>
 <View style={{flex:1}}><Action kind={mode==="camera"?"primary":"secondary"} icon="camera-outline" label="Camera" disabled={work.busy||remaining===0} onPress={()=>{if(mode!=="camera"){R(false);M("camera");}}}/></View>
 <View style={{flex:1}}><Action kind="secondary" icon="images-outline" label="Choose photos" disabled={work.busy||remaining===0} onPress={pick}/></View>
 </View>
 {mode==="camera"&&remaining>0&&!uploading&&(!permission?.granted?<Action label="Enable camera" onPress={()=>void request()}/>:<>
 <View style={{height:340,overflow:"hidden",borderRadius:6}}><CameraView style={{flex:1}} ref={camera} facing="back" onCameraReady={()=>R(true)}/></View>
 <Action kind="primary" icon="camera-outline" label={"Take photo ("+(existing+uploaded+pending.length+1)+"/"+cap+")"} disabled={!ready||work.busy} onPress={snap}/>
 </>)}
 {pending.length>0&&<Panel>
 <Line>{pending.length} photograph{pending.length===1?"":"s"} selected</Line>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{pending.map(p=><Pressable key={p.id} disabled={work.busy} accessibilityRole="button" accessibilityLabel="Review photograph" onPress={()=>{A(p.id);R(false);M("review");}} style={{borderWidth:2,borderColor:selected?.id===p.id?"#12065C":"transparent",borderRadius:6}}><Image source={{uri:p.uri}} style={{width:76,height:76,borderRadius:4}}/></Pressable>)}</ScrollView>
 {mode==="review"&&selected&&<><Image source={{uri:selected.uri}} style={{height:260,width:"100%",borderRadius:6}} resizeMode="contain"/>{!propertyId&&!work.busy&&<Field label="Caption (optional)" value={selected.caption} onChange={v=>P(old=>old.map(p=>p.id===selected.id?{...p,caption:v.slice(0,300)}:p))}/>}<Action kind="danger" icon="trash-outline" label="Remove selected photograph" disabled={work.busy} onPress={()=>P(old=>old.filter(p=>p.id!==selected.id))}/></>}
 {mode==="camera"&&<Action kind="secondary" label="Review photographs" disabled={work.busy} onPress={()=>{R(false);M("review");}}/>}
 <Action icon="cloud-upload-outline" label={uploading?"Uploading…":"Upload "+pending.length+" photograph"+(pending.length===1?"":"s")} disabled={work.busy} onPress={save}/>
 </Panel>}
 {remaining===0&&!pending.length&&<Line>Photograph limit reached. Remove an existing photo from the report to add another.</Line>}
 </>}
 </Screen>;
}
