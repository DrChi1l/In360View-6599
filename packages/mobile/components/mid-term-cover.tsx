import {useState,useEffect} from "react";
import * as Crypto from "expo-crypto";
import {saveCameraShotToGallery} from "@/lib/report-gallery";
import {propertyAlbumAddress} from "@/lib/report-gallery-names";
import {cameraRollWarning} from "@/lib/automatic-photo-save";
import {sessionUserId} from "@/lib/session";
import {Image,View} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {manipulateAsync,SaveFormat} from "expo-image-manipulator";
import {File} from "expo-file-system";
import {client} from "@/lib/api";
import {Panel,Section,Action,Line} from "@/components/mobile-ui";
import {Field,useWork} from "@/components/editor-ui";
type Detail=Awaited<ReturnType<typeof client.reports.get>>;
export function MidTermCover({d,refresh}:{d:Detail;refresh:()=>Promise<unknown>}){
 const [name,N]=useState(d.report.clerkName??"");const [note,S]=useState("");const [photoWarning,setPhotoWarning]=useState("");const work=useWork();
 useEffect(()=>N(d.report.clerkName??""),[d.report.clerkName]);
 const locked=!!d.report.lockedAt||d.signatures.length>0;
 const done=async()=>{await refresh();S("Cover saved. Generate a fresh PDF in Preview, PDF & email.");};
 const save=(input:{preparedBy?:string;logoMode?:"saved"|"default";coverJpeg?:string})=>void work.run(async()=>{S("");await client.reports.updateCover({reportId:d.report.id,...input});await done();});
 const pick=(source:"camera"|"library",kind:"cover"|"logo")=>void work.run(async()=>{
  S("");setPhotoWarning("");
  const owner=sessionUserId();
  if(!owner)throw Error("Sign in again before changing the report cover.");
  if(source==="camera"&&!(await ImagePicker.requestCameraPermissionsAsync()).granted)throw Error("Camera permission is required.");
  const options:ImagePicker.ImagePickerOptions={mediaTypes:["images"],allowsMultipleSelection:false,quality:1};
  const result=source==="camera"?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options);
  if(result.canceled)return;
  const photo=result.assets[0];if(!photo)return;
  const current=()=>sessionUserId()===owner;
  if(!current())throw Error("The signed-in account changed. Try again from the original account.");
  if(source==="camera")setPhotoWarning(cameraRollWarning(await saveCameraShotToGallery(owner,d.report.id,Crypto.randomUUID(),photo.uri,current,propertyAlbumAddress(d.property))));
  if(!current())throw Error("The signed-in account changed. Try again from the original account.");
  const limit=kind==="cover"?1600:640;
  const scale=Math.min(1,limit/Math.max(photo.width||limit,photo.height||limit));
  const prepared=await manipulateAsync(photo.uri,[{resize:{width:Math.max(1,Math.round((photo.width||limit)*scale))}}],{compress:.82,format:kind==="cover"?SaveFormat.JPEG:SaveFormat.PNG,base64:true});
  try{
   if(!current())throw Error("The signed-in account changed. Try again from the original account.");
   if(!prepared.base64)throw Error("Unable to prepare image.");
   if(kind==="cover")await client.reports.updateCover({reportId:d.report.id,coverJpeg:prepared.base64});
   else await client.account.saveLogo({reportId:d.report.id,png:prepared.base64});
   await done();
  }finally{if(prepared.uri!==photo.uri)try{new File(prepared.uri).delete();}catch{}}
 });
 return <Panel><Section title="Report cover"/><Line muted>Use a front door or exterior photograph. The PDF fades it into a white title area.</Line>
 {d.frontPhoto&&<Image source={{uri:d.frontPhoto.fullUrl}} style={{width:"100%",height:190}} resizeMode="contain"/>}
 {locked?<Line>Prepared by: {d.report.clerkName??"In360View"}</Line>:<><View style={{flexDirection:"row",gap:7}}><View style={{flex:1}}><Action label="Take cover photo" icon="camera-outline" disabled={work.busy} onPress={()=>pick("camera","cover")}/></View><View style={{flex:1}}><Action label="Choose photo" icon="images-outline" disabled={work.busy} onPress={()=>pick("library","cover")}/></View></View><Field label="Prepared by" value={name} onChange={N}/><Action label="Save preparer" disabled={work.busy||!name.trim()||name.length>160} onPress={()=>save({preparedBy:name.trim()})}/></>}
 <Section title="Report logo"/><View style={{backgroundColor:"white",padding:8}}><Image accessibilityLabel="Report logo" source={d.logoUrl?{uri:d.logoUrl}:require("../../web/public/images/logo-wordmark.png")} resizeMode="contain" style={{height:76,width:"100%"}}/></View>
 {!locked&&<><Action kind="secondary" label="Choose custom logo" disabled={work.busy} onPress={()=>pick("library","logo")}/><Action kind="quiet" label="Use saved company logo" disabled={work.busy} onPress={()=>save({logoMode:"saved"})}/><Action kind="quiet" label="Use In360View logo" disabled={work.busy} onPress={()=>save({logoMode:"default"})}/></>}
 {locked&&<Line muted>Cover settings are protected after signing.</Line>}{work.busy&&<Line muted>Saving…</Line>}{work.error&&<Line>{work.error}</Line>}{note&&<Line>{note}</Line>}{photoWarning&&<Line>{photoWarning}</Line>}</Panel>;
}
