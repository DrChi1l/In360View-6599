import {useEffect} from "react";
import {AppState,Platform} from "react-native";
import {useRouter} from "expo-router";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as Notifications from "expo-notifications";
import {useQuery} from "@tanstack/react-query";
import {client,orpc} from "./api";
import {sessionUserId,useSession} from "./session";

const setting="in360view.push.consent.v1", pending="in360view.push.revoke.v1";
export const nativePushEnabled=Platform.OS!=="web"&&Constants.expoConfig?.extra?.nativePushEnabled===true;
export const directApplePush=Platform.OS==="ios"&&Constants.expoConfig?.extra?.directApplePush===true;
export const directGooglePush=Platform.OS==="android"&&Constants.expoConfig?.extra?.directGooglePush===true;
type Consent={userId:string;proof:string};
let queue:Promise<unknown>=Promise.resolve();
let lastRenewed=0;
let lastProof:string|undefined;
function serial<T>(work:()=>Promise<T>):Promise<T>{
 const task=queue.then(work,work);queue=task.catch(()=>null);return task;
}
async function consent():Promise<Consent|null>{
 if(!nativePushEnabled)return null;
 const value=await SecureStore.getItemAsync(setting);
 return value?JSON.parse(value) as Consent:null;
}
export async function pushEnabledOnThisDevice(){
 return (await consent())?.userId===sessionUserId()&&!!sessionUserId();
}
async function flushRevocation(){
 const proof=await SecureStore.getItemAsync(pending);
 if(!proof)return;
 const result=await fetch("https://www.in360view.co.uk/api/app/notification-device/revoke",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({proof}),signal:AbortSignal.timeout(2500),
 });
 if(!result.ok)throw Error("Device removal is pending until you reconnect.");
 await SecureStore.deleteItemAsync(pending);
}
async function removeConsent(value:Consent){
 // Store removal before clearing consent, so an offline sign-out retries later.
 await SecureStore.setItemAsync(pending,value.proof);
 await SecureStore.deleteItemAsync(setting);
 await Promise.allSettled([Notifications.dismissAllNotificationsAsync(),Notifications.clearLastNotificationResponseAsync()]);
 await flushRevocation();
}
export function disableAdminNotifications(){
 if(!nativePushEnabled)return Promise.resolve();
 return serial(async()=>{
  const value=await consent();
  if(value)await removeConsent(value);else await flushRevocation();
 });
}
function allowed(permissions:Notifications.NotificationPermissionsStatus){
 if(directApplePush)return permissions.ios?.status===Notifications.IosAuthorizationStatus.AUTHORIZED && permissions.ios?.allowsAlert===true;
 return permissions.granted||permissions.ios?.status===Notifications.IosAuthorizationStatus.PROVISIONAL;
}
async function register(value:Consent){
 const projectId=Constants.expoConfig?.extra?.eas?.projectId;
 const platform=Platform.OS;
 if(platform!=="ios"&&platform!=="android")throw Error("Notifications are not configured for this build.");
 let token:string;
 if(directApplePush||directGooglePush){
  const native=await Notifications.getDevicePushTokenAsync();
  if(native.type!==platform||typeof native.data!=="string")throw Error("Could not register this phone for alerts.");
  token=directApplePush?"apns:"+native.data.toLowerCase():"fcm:"+native.data;
 }else{
  if(!projectId)throw Error("Notifications are not configured for this build.");
  token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
 }
 if(sessionUserId()!==value.userId)throw Error("Sign in again before enabling notifications.");
 await client.mobileNotifications.register({token,proof:value.proof,platform});
 // If writing local consent fails, revoke the server registration immediately.
 try {await SecureStore.setItemAsync(setting,JSON.stringify(value));}
 catch(error){await removeConsent(value).catch(()=>null);throw error;}
 lastRenewed=Date.now();lastProof=value.proof;
}
export function enableAdminNotifications(){
 return serial(async()=>{
  const userId=sessionUserId();
  if(!userId||!nativePushEnabled)throw Error("Phone notifications are not configured for this build.");
  await flushRevocation();
  const old=await consent();
  if(old&&old.userId!==userId)await removeConsent(old);
  if(Platform.OS==="android")await Notifications.setNotificationChannelAsync("admin-updates",{
   name:"In360View admin updates",importance:Notifications.AndroidImportance.HIGH,sound:"default",lockscreenVisibility:Notifications.AndroidNotificationVisibility.PRIVATE,
  });
  const permission=await Notifications.getPermissionsAsync();
  if(!allowed(permission)&&!allowed(await Notifications.requestPermissionsAsync()))
   throw Error("Allow In360View notifications in your phone settings and try again.");
  const proof=old?.userId===userId?old.proof:Array.from(await Crypto.getRandomBytesAsync(32),b=>b.toString(16).padStart(2,"0")).join("");
  await register({userId,proof});
 });
}
export function useAdminNotificationDelivery(){
 const session=useSession(),router=useRouter();
 const me=useQuery({...orpc.account.me.queryOptions(),enabled:!!session&&nativePushEnabled});
 const userId=session?.userId;
 const isAdmin=!!userId&&me.data?.id===userId&&me.data.role==="admin";
 const verifiedNonAdmin=!!userId&&!!me.data&&me.data.id===userId&&me.data.role!=="admin";
 useEffect(()=>{
  if(!nativePushEnabled)return;
  const refresh=()=>void serial(async()=>{
   await flushRevocation();
   const value=await consent();
   if(!value||!userId)return;
   if(value.userId!==userId||verifiedNonAdmin){await removeConsent(value);return;}
   if(!isAdmin||sessionUserId()!==userId)return;
   if(!allowed(await Notifications.getPermissionsAsync())){await removeConsent(value);return;}
   if(value.proof!==lastProof||Date.now()-lastRenewed>3600_000)await register(value);
  }).catch(()=>null);
  refresh();
  const sub=AppState.addEventListener("change",s=>{if(s==="active")refresh();});
  return ()=>sub.remove();
 },[isAdmin,userId,verifiedNonAdmin]);
 useEffect(()=>{
  if(!nativePushEnabled||!isAdmin)return;
  let active=true;
  const open=(response:Notifications.NotificationResponse|null)=>{
   if(!active||sessionUserId()!==userId||response?.notification.request.content.data?.screen!=="admin-notifications")return;
   void Notifications.clearLastNotificationResponseAsync().catch(()=>null);
   router.navigate("/admin-notifications");
  };
  const sub=Notifications.addNotificationResponseReceivedListener(open);
  void Notifications.getLastNotificationResponseAsync().then(open).catch(()=>null);
  return ()=>{active=false;sub.remove();};
 },[isAdmin,router,userId]);
}
if(nativePushEnabled)Notifications.setNotificationHandler({handleNotification:async()=>({
 shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false,
})});
