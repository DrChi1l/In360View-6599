import {useEffect,useRef,useState} from "react";
import {Alert,AppState,Image} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {Action,Line,Panel} from "@/components/mobile-ui";
import {guruPhoneModelReady,installGuruPhoneModel,removeGuruPhoneModel,suggestGuruPhonePhoto} from "@/lib/guru-phone-model";
import {guruCandidates,type GuruPhotoSuggestion,type GuruRoomItem} from "@/lib/guru-phone-routing";

type Props = {
  room: string;
  items: readonly GuruRoomItem[];
  disabled: boolean;
  placement?: "offline"|"online";
  onConfirm: (asset:ImagePicker.ImagePickerAsset,itemId:string|null)=>Promise<void>;
};
export function GuruPhonePhotoPilot({room,items,disabled,onConfirm,placement="offline"}:Props) {
  const [ready,setReady]=useState(guruPhoneModelReady), [progress,setProgress]=useState("");
  const [message,setMessage]=useState("");
  const online=placement==="online";
  const [review,setReview]=useState<{photo:ImagePicker.ImagePickerAsset;suggestion:GuruPhotoSuggestion}|null>(null);
  const task=useRef<AbortController|null>(null), mounted=useRef(false), selecting=useRef(false);
  useEffect(()=>{
    mounted.current=true;
    const sub=AppState.addEventListener("change",state=>{
      if(state==="active")setReady(guruPhoneModelReady());
      if(state==="background"&&!selecting.current){task.current?.abort();setReview(null);}
    });
    return()=>{mounted.current=false;task.current?.abort();sub.remove();};
  },[]);
  async function run(label:string,fn:(signal:AbortSignal)=>Promise<void>){
    if(task.current)return;
    const current=new AbortController();
    task.current=current;setMessage("");setProgress(label);
    try{await fn(current.signal);}
    catch(e){if(mounted.current&&!current.signal.aborted)setMessage(e instanceof Error?e.message:"Guru could not finish. Use the standard photo controls.");}
    finally{
      task.current=null;
      if(mounted.current){setReady(guruPhoneModelReady());setProgress("");}
    }
  }
  function install(){
    Alert.alert("Download the offline Guru model?","About 1.55 GB over Wi-Fi. Keep at least 1 GB extra free for inspections. Only the model is downloaded; photos do not leave this phone.",[
      {text:"Cancel",style:"cancel"},
      {text:"Download",onPress:()=>void run("Preparing download…",signal=>installGuruPhoneModel(setProgress,signal))},
    ]);
  }
  async function analyse(signal:AbortSignal){
    setReview(null);
    let picked: ImagePicker.ImagePickerResult;
    selecting.current=true;
    try{picked=await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsMultipleSelection:false,quality:1});}
    finally{selecting.current=false;}
    if(picked.canceled||!mounted.current||signal.aborted)return;
    const photo=picked.assets[0];
    if(!photo)return;
    setProgress("Looking at the photo on this phone…");
    let suggestion:GuruPhotoSuggestion;
    const timer=setTimeout(()=>{task.current?.abort();if(mounted.current)setMessage("Analysis took too long. Use the standard photo controls.");},60_000);
    try{suggestion=await suggestGuruPhonePhoto(photo.uri,photo.width,photo.height,room,items,signal);}
    catch{if(!signal.aborted&&mounted.current)setMessage("Guru could not analyse this photo. Use the standard photo controls.");return;}
    finally{clearTimeout(timer);}
    if(mounted.current&&!signal.aborted)setReview({photo,suggestion});
  }
  return <Panel>
    <Line>Guru photo suggestions · On-device pilot</Line>
    <Line muted>One practice photo at a time. Guru only suggests a destination. {online?"Confirm to add it to your selection, then upload separately.":"Confirm to save it to this offline draft, then sync separately."}</Line>
    {!ready?<Action kind="secondary" label="Download offline model" disabled={disabled||!!progress} onPress={install}/>:<>
      <Action kind="secondary" icon="sparkles-outline" label="Choose a photo for Guru" disabled={disabled||!!progress||!guruCandidates(items).length} onPress={()=>void run("Opening Photos…",analyse)}/>
      <Action kind="quiet" label="Remove offline model" disabled={disabled||!!progress} onPress={()=>{if(!removeGuruPhoneModel())setMessage("Could not remove the model yet.");setReady(guruPhoneModelReady());setReview(null);}}/>
    </>}
    {progress&&<><Line muted>{progress}</Line>{progress!=="Saving on this phone…"&&<Action kind="quiet" label="Cancel Guru operation" onPress={()=>task.current?.abort()}/>}</>}
    {message&&<Line>{message}</Line>}
    {review&&<><Image accessibilityLabel="Photo selected for Guru" source={{uri:review.photo.uri}} style={{width:"100%",height:170}} resizeMode="contain"/>
      <Line>{review.suggestion?"Suggested: "+review.suggestion.label:"Not sure where this belongs. Choose a destination manually with the standard photo controls."}</Line>
      {review.suggestion&&<Action label={online?"Confirm for review":"Confirm and save on this phone"} disabled={disabled||!!progress} onPress={()=>{
        const value=review.suggestion;
        if(!value)return;
        void run("Saving on this phone…",async()=>{await onConfirm(review.photo,value.itemId);if(mounted.current){setReview(null);setMessage(online?"Added to your selection. Not uploaded.":"Photo saved in the encrypted draft. Not uploaded.");}});
      }}/>}
      <Action kind="quiet" label="Dismiss suggestion" disabled={!!progress} onPress={()=>setReview(null)}/>
    </>}
  </Panel>;
}
