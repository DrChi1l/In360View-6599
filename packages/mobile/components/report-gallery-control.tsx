import {useEffect,useState} from "react";
import {Action,Line,Panel} from "./mobile-ui";
import {reportGalleryEnabled,reportGallerySupported,setReportGalleryEnabled} from "../lib/report-gallery";
import {reportGalleryName} from "../lib/report-gallery-names";

export function ReportGalleryControl({owner,reportId,disabled}:{owner:string;reportId:string;disabled?:boolean}){
 const [enabled,setEnabled]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>{
  let active=true;
  setEnabled(null);setMessage("");
  if(reportGallerySupported)void reportGalleryEnabled(owner).then(value=>{if(active)setEnabled(value);}).catch(()=>{if(active)setMessage("Could not read the camera roll setting.");});
  return ()=>{active=false;};
 },[owner]);
 if(!reportGallerySupported)return null;
 async function update(value:boolean){
  setBusy(true);setMessage("");
  try{await setReportGalleryEnabled(owner,value);setEnabled(value);}
  catch(error){setMessage(error instanceof Error?error.message:"Could not change the camera roll setting.");}
  finally{setBusy(false);}
 }
 return <Panel><Line>{enabled===null?"Camera roll copies":enabled?"Camera roll copies on":"Camera roll copies off"}</Line>
 {enabled&&<Line muted>New camera shots are saved to {reportGalleryName(reportId)} in Photos. Existing library photos aren’t copied again. Photos may sync with your phone’s cloud backup.</Line>}
 {!!message&&<Line>{message}</Line>}
 {enabled!==null&&<Action kind="quiet" icon="images-outline" label={enabled?"Turn off camera roll copies":"Turn on camera roll copies"} disabled={busy||disabled} onPress={()=>void update(!enabled)}/>}
 </Panel>;
}
