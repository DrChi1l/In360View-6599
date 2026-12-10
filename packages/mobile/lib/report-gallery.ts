import {requireOptionalNativeModule} from "expo";
import * as SecureStore from "expo-secure-store";
import {Platform} from "react-native";
import {reportGalleryFilename,reportGalleryName} from "./report-gallery-names";

const gallery=requireOptionalNativeModule<{enable():Promise<boolean>;save(uri:string,album:string,filename:string):Promise<boolean>}>("ReportGallery");
const key=(owner:string)=>"in360.report-gallery.v1."+owner;
const options={keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
export const reportGallerySupported=!!gallery&&(Platform.OS==="ios"||(Platform.OS==="android"&&Number(Platform.Version)>=29));
export async function reportGalleryEnabled(owner:string){
 return reportGallerySupported&&await SecureStore.getItemAsync(key(owner),options)==="yes";
}
export async function setReportGalleryEnabled(owner:string,enabled:boolean){
 if(!gallery||!reportGallerySupported)throw Error("Report albums are unavailable on this device.");
 if(enabled&&!(await gallery.enable()))throw Error("Allow Photos access for In360View in Settings to use report albums.");
 if(enabled)await SecureStore.setItemAsync(key(owner),"yes",options);
 else await SecureStore.deleteItemAsync(key(owner),options);
}
export async function copyReportPhotoToGallery(owner:string,reportId:string,clientId:string,preparedJpeg:string){
 try{
  if(!await reportGalleryEnabled(owner))return "off";
  return (await gallery!.save(preparedJpeg,reportGalleryName(reportId),reportGalleryFilename(clientId)))?"saved":"failed";
 }catch{return "failed";}
}
