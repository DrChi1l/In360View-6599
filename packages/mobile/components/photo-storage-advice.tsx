import {useCallback,useState} from "react";
import {useFocusEffect} from "expo-router";
import {AppState,Platform} from "react-native";
import {Paths} from "expo-file-system";
import {Line} from "./mobile-ui";
import {photoStorageLevel} from "../lib/photo-storage-budget";

export function availablePhotoStorage() {
  if(Platform.OS!=="android"&&Platform.OS!=="ios")return undefined;
  try{return Paths.availableDiskSpace;}catch{return undefined;}
}

export function assertPhotoWriteSpace(bytes?:number) {
  if(photoStorageLevel(availablePhotoStorage(),bytes)==="critical"){
    throw Error("Not enough free phone storage to save this photo safely. Free up space and retry. Photos already saved are kept.");
  }
}

export function PhotoStorageAdvice(){
  const [available,setAvailable]=useState<number|undefined>(undefined);
  useFocusEffect(useCallback(()=>{
    const refresh=()=>setAvailable(availablePhotoStorage());
    refresh();
    const sub=AppState.addEventListener("change",state=>{if(state==="active")refresh();});
    return ()=>sub.remove();
  },[]));
  const level=photoStorageLevel(available);
  const free=typeof available==="number"&&level!=="unknown"?` ${Math.floor(available/1024**2)} MB free.`:"";
  return <Line muted={level==="ready"||level==="unknown"}>
    {level==="unknown"?"Before a photo-heavy inspection, check your phone has at least 1 GB free.":level==="critical"?"Phone storage is critically low. Free up space before taking photos.":level==="low"?"Phone storage is low. Free up at least 1 GB before a photo-heavy inspection.":"For a photo-heavy inspection, keep at least 1 GB free on this phone."}{free}
  </Line>;
}
