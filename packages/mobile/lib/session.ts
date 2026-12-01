import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
// First mobile milestone: memory-only session, no persisted customer data or credentials.
import { useSyncExternalStore } from "react";
// Supabase publishable client credentials are public by design. Never embed service-role keys.
// Keep these static in the native bundle: Xcode may not inherit Expo environment variables.
const url="https://gnlfrpxzggvxwlycjigh.supabase.co";
const key="sb_publishable_VFRhtxkfn8FA6aHFInhtCw_6AtSFkLm";
export const authConfigured=/^https:\/\/[a-z0-9.-]+(?::443)?$/i.test(url)&&Boolean(key)&&!key.startsWith("sb_secret_");
type Session={token:string;expiresAt:number;userId:string};
let current:Session|null=null;
let expiry:ReturnType<typeof setTimeout>|undefined;
const listeners=new Set<()=>void>();
function publish(s:Session|null){
 if(expiry)clearTimeout(expiry);
 current=s;
 if(s)expiry=setTimeout(()=>publish(null),Math.max(0,s.expiresAt-Date.now()));
 listeners.forEach(fn=>fn());
}
export function useSession(){return useSyncExternalStore(fn=>{listeners.add(fn);return()=>{listeners.delete(fn);};},()=>current,()=>null);}
export function accessToken(){return current&&current.expiresAt>Date.now()?current.token:null;}
export function expireSession(){if(current&&!accessToken())publish(null);}
export async function signIn(email:string,password:string){
 if(!authConfigured)throw new Error("Mobile sign-in is not configured. Set the public Supabase values first.");
 const result=await fetch(url+"/auth/v1/token?grant_type=password",{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({email:email.trim(),password})});
 if(!result.ok)throw new Error(result.status===429?"Too many attempts. Try again later.":"Sign-in failed. Check your email, password and confirmation status.");
 const body=await result.json();
 if(typeof body.access_token!=="string"||typeof body.user?.id!=="string"||!Number.isFinite(body.expires_in)||body.expires_in<=30)throw new Error("Invalid sign-in response.");
 publish({token:body.access_token,userId:body.user.id,expiresAt:Date.now()+(body.expires_in-15)*1000});
}
export async function signOut(){
 if(Platform.OS==="android"||Platform.OS==="ios")await SecureStore.deleteItemAsync("in360view.offline.enabled.v1");
 const token=accessToken();publish(null);
 if(token)try{await fetch(url+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token}});}catch{/* Local sign-out is immediate even offline. */}
}
