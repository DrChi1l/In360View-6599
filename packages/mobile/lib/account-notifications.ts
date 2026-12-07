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
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),2500);
 const result=await fetch("https://www.in360view.co.uk/api/app/notification-device/revoke",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({proof}),signal:controller.signal,
 }).finally(()=>clearTimeout(timer));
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
export function disablePhoneNotifications(){
 if(!nativePushEnabled)return Promise.resolve();
 return serial(async()=>{
  const value=await consent();
  if(value)await removeConsent(value);else await flushRevocation();
 });
}
function allowed(permissions:Notifications.NotificationPermissionsStatus){
 return permissions.ios?permissions.ios.status===Notifications.IosAuthorizationStatus.AUTHORIZED
  &&permissions.ios.allowsDisplayOnLockScreen!==false:permissions.granted;
}
async function register(value:Consent){
 const projectId=Constants.expoConfig?.extra?.eas?.projectId;
 const platform=Platform.OS;
 if((platform!=="ios"&&platform!=="android")||!projectId)throw Error("Notifications are not configured for this build.");
 const {data:token}=await Notifications.getExpoPushTokenAsync({projectId});
 if(sessionUserId()!==value.userId)throw Error("Sign in again before enabling notifications.");
 await client.mobileNotifications.register({token,proof:value.proof,platform});
 // If writing local consent fails, revoke the server registration immediately.
 try {await SecureStore.setItemAsync(setting,JSON.stringify(value));}
 catch(error){await removeConsent(value).catch(()=>null);throw error;}
 lastRenewed=Date.now();lastProof=value.proof;
}
export function enablePhoneNotifications(){
 return serial(async()=>{
  const userId=sessionUserId();
  if(!userId||!nativePushEnabled)throw Error("Phone notifications are not configured for this build.");
  await flushRevocation();
  const old=await consent();
  if(old&&old.userId!==userId)await removeConsent(old);
  if(Platform.OS==="android")await Notifications.setNotificationChannelAsync("account-updates",{
   name:"In360View account updates",importance:Notifications.AndroidImportance.HIGH,sound:"default",lockscreenVisibility:Notifications.AndroidNotificationVisibility.PRIVATE,
  });
  const permission=await Notifications.getPermissionsAsync();
  if(!allowed(permission)&&!allowed(await Notifications.requestPermissionsAsync({ios:{allowAlert:true,allowSound:true}})))
   throw Error("Allow In360View notifications and Lock Screen in your phone settings, then try again.");
  const proof=old?.userId===userId?old.proof:Array.from(await Crypto.getRandomBytesAsync(32),b=>b.toString(16).padStart(2,"0")).join("");
  await register({userId,proof});
 });
}
export function useAccountNotificationDelivery(){
 const session=useSession(),router=useRouter();
 const me=useQuery({...orpc.account.me.queryOptions(),enabled:!!session&&nativePushEnabled});
 const userId=session?.userId;
 const verified=!!userId&&me.data?.id===userId;
 const role=verified?me.data?.role:null;
 useEffect(()=>{
  if(!nativePushEnabled)return;
  const refresh=()=>void serial(async()=>{
   await flushRevocation();
   const value=await consent();
   if(!value||!userId)return;
   if(value.userId!==userId){await removeConsent(value);return;}
   if(!verified||sessionUserId()!==userId)return;
   if(!allowed(await Notifications.getPermissionsAsync())){await removeConsent(value);return;}
   if(value.proof!==lastProof||Date.now()-lastRenewed>3600_000)await register(value);
  }).catch(()=>null);
  refresh();
  const sub=AppState.addEventListener("change",s=>{if(s==="active")refresh();});
  return ()=>sub.remove();
 },[verified,userId]);
 useEffect(()=>{
  if(!nativePushEnabled||!verified)return;
  let active=true;
  const open=(response:Notifications.NotificationResponse|null)=>{
   if(!active||sessionUserId()!==userId)return;
   const screen=response?.notification.request.content.data?.screen;
   const destination=screen==="admin-notifications"&&role==="admin"?"/admin-notifications":
    screen==="published-reports"&&(role==="agency"||role==="landlord")?"/published-reports":
    screen==="my-booking-updates"?"/my-booking-updates":null;
   if(!response||!destination)return;
   // Recheck the active account before opening. Every destination enforces its own server access.
   void consent().then(value=>{
    if(!active||value?.userId!==userId||sessionUserId()!==userId)return;
    void Notifications.clearLastNotificationResponseAsync().catch(()=>null);
    router.navigate(destination);
   }).catch(()=>null);
  };
  const sub=Notifications.addNotificationResponseReceivedListener(open);
  void Notifications.getLastNotificationResponseAsync().then(open).catch(()=>null);
  return ()=>{active=false;sub.remove();};
 },[verified,role,router,userId]);
}
if(nativePushEnabled)Notifications.setNotificationHandler({handleNotification:async()=>({
 shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false,
})});
