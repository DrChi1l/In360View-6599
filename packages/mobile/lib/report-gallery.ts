import {requireOptionalNativeModule} from "expo";
import * as SecureStore from "expo-secure-store";
import {Platform} from "react-native";
import {reportGalleryFilename,reportGalleryName,reportGalleryTitle} from "./report-gallery-names";
import {autoSavePreference,saveAutomaticCameraCopy} from "./automatic-photo-save";

const gallery=requireOptionalNativeModule<{enable():Promise<boolean>;save(uri:string,album:string,filename:string):Promise<boolean>;saveNamed?(uri:string,key:string,title:string,filename:string):Promise<boolean>}>("ReportGallery");
const key=(owner:string)=>"in360.report-gallery.v1."+owner;
const options={keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
export const reportGallerySupported=!!gallery&&(Platform.OS==="ios"||(Platform.OS==="android"&&Number(Platform.Version)>=29));
export async function reportGalleryEnabled(owner:string){
 return reportGallerySupported&&autoSavePreference(await SecureStore.getItemAsync(key(owner),options));
}
export async function setReportGalleryEnabled(owner:string,enabled:boolean){
 if(!reportGallerySupported)throw Error("Camera roll copies are unavailable on this device.");
 await SecureStore.setItemAsync(key(owner),enabled?"yes":"no",options);
}
let checking:Promise<boolean>|undefined;
function permission(){
 if(!checking)checking=gallery!.enable().finally(()=>{checking=undefined;});
 return checking;
}
/** Use only for a new in-app camera shot, never for a library import or upload. */
export function saveCameraShotToGallery(owner:string,albumId:string,photoId:string,cameraJpeg:string,current:()=>boolean,address?:string){
 return saveAutomaticCameraCopy({
  supported:reportGallerySupported,
  current,permission,
  enabled:()=>reportGalleryEnabled(owner),
  write:()=>{
   const key=reportGalleryName(albumId);
   const filename=reportGalleryFilename(photoId);
   return Platform.OS==="ios"&&gallery!.saveNamed
    ?gallery!.saveNamed(cameraJpeg,key,reportGalleryTitle(address),filename)
    :gallery!.save(cameraJpeg,key,filename);
  },
 });
}
