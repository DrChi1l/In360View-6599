import {useEffect,useState} from "react";
import {Alert} from "react-native";
import {Action,Line,Panel} from "./mobile-ui";
import {reportGalleryEnabled,reportGallerySupported,setReportGalleryEnabled} from "../lib/report-gallery";
import {reportGalleryName} from "../lib/report-gallery-names";

export function ReportGalleryControl({owner,reportId,disabled}:{owner:string;reportId:string;disabled?:boolean}){
 const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{
  let active=true;
  setEnabled(false);setMessage("");
  if(reportGallerySupported)void reportGalleryEnabled(owner).then(value=>{if(active)setEnabled(value);}).catch(()=>{});
  return ()=>{active=false;};
 },[owner]);
 if(!reportGallerySupported)return null;
 async function update(value:boolean){
  setBusy(true);setMessage("");
  try{await setReportGalleryEnabled(owner,value);setEnabled(value);}
  catch(error){setMessage(error instanceof Error?error.message:"Could not change the camera roll setting.");}
  finally{setBusy(false);}
 }
 function toggle(){
  if(enabled){void update(false);return;}
  Alert.alert("Save copies to your camera roll?","New photos saved for an inspection will also go into its own album in Photos. Copies sit outside In360View and may sync to iCloud Photos or Google Photos if your phone backs them up. Only enable this on a device you control.",[{text:"Cancel",style:"cancel"},{text:"Turn on",onPress:()=>void update(true)}]);
 }
 return <Panel><Line>{enabled?"Camera roll copies on":"Camera roll copies off"}</Line>
 {enabled&&<Line muted>Album: {reportGalleryName(reportId)}. It appears after the first photo is saved.</Line>}
 {!!message&&<Line>{message}</Line>}
 <Action kind="quiet" icon="images-outline" label={enabled?"Turn off camera roll copies":"Turn on camera roll copies"} disabled={busy||disabled} onPress={toggle}/>
 </Panel>;
}
