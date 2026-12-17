import * as SecureStore from "expo-secure-store";
import {deviceSignIn} from "./device-signin";
import {createDeviceGrant,parseDeviceGrant,rotateDeviceGrant} from "./device-grant";
import {requestPasswordSession} from "./password-login";
import {createIdleWindow,onNativeInteraction} from "./native-idle";
import { Platform } from "react-native";
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { createPkceCallback, mobileRedirect, base64Url } from "./mobile-auth-flow";
// Access tokens stay memory-only; iOS can opt in to a device-protected refresh grant.
import { useSyncExternalStore } from "react";
// Supabase publishable client credentials are public by design. Never embed service-role keys.
// Keep these static in the native bundle: Xcode may not inherit Expo environment variables.
const url="https://gnlfrpxzggvxwlycjigh.supabase.co";
const key="sb_publishable_VFRhtxkfn8FA6aHFInhtCw_6AtSFkLm";
export const authConfigured=/^https:\/\/[a-z0-9.-]+(?::443)?$/i.test(url)&&Boolean(key)&&!key.startsWith("sb_secret_");
type Session={token:string;expiresAt:number;userId:string;deviceUnlock:boolean};
let current:Session|null=null;
let clearingLocalSignIn=false;
let expiry:ReturnType<typeof setTimeout>|undefined;
const listeners=new Set<()=>void>();
const native=Platform.OS==="ios"||Platform.OS==="android";
const idle=createIdleWindow(()=>{
 const session=current;publish(null);
 // An opted-in device locks locally at five minutes. Explicit sign-out still revokes.
 if(session&&!session.deviceUnlock)void revoke(session.token);
});
if(native)onNativeInteraction(()=>idle.touch());
function publish(s:Session|null){
 if(expiry)clearTimeout(expiry);
 current=s;
 if(native){if(s)idle.start();else idle.stop();}
 if(s)expiry=setTimeout(()=>publish(null),Math.max(0,s.expiresAt-Date.now()));
 listeners.forEach(fn=>fn());
}
export function useSession(){return useSyncExternalStore(fn=>{listeners.add(fn);return()=>{listeners.delete(fn);};},()=>current,()=>null);}
export function accessToken(){return current&&current.expiresAt>Date.now()&&!(native&&idle.due())?current.token:null;}
export function sessionUserId(){return accessToken()?current?.userId??null:null;}
export function expireSession(){if(native&&idle.check())return;if(current&&!accessToken())publish(null);}
type SignUpDetails={email:string;password:string;name:string;role:"clerk"|"agency"|"landlord";companyName:string};
type Provider="google"|"apple";
const authHeaders={apikey:key,"Content-Type":"application/json"};
function requireConfig(){if(!authConfigured)throw Error("Mobile sign-in is not configured.");}
function adopt(body:any,deviceUnlock=false,deviceDeadline=Infinity){
 if(typeof body.access_token!=="string"||typeof body.user?.id!=="string"||!Number.isFinite(body.expires_in)||body.expires_in<=30)throw Error("Invalid sign-in response.");
 publish({token:body.access_token,userId:body.user.id,deviceUnlock,expiresAt:Math.min(Date.now()+(body.expires_in-15)*1000,deviceDeadline)});
}
function errorMessage(body:any,status:number,action:string){
 const code=String(body?.error_code??body?.code??"");
 if(status===429)return "Too many attempts. Try again shortly.";
 if(code==="email_not_confirmed")return "Confirm your email address first, then sign in.";
 if(code==="user_already_exists"||code==="email_exists")return "An account already exists. Sign in instead.";
 if(code==="weak_password")return "Choose a stronger password.";
 if(code==="signup_disabled")return "New account registration is disabled. Contact In360View support.";
 if(code==="provider_disabled")return "This sign-in provider has not yet been enabled by In360View.";
 return action==="signup"?"Unable to create your account. Check the details and try again.":"Sign-in failed. Check your credentials or email confirmation.";
}
async function authRequest(path:string,data:unknown,action:string){
 requireConfig();
 const result=await fetch(url+"/auth/v1/"+path,{method:"POST",headers:authHeaders,body:JSON.stringify(data)});
 const body=await result.json().catch(()=>null);
 if(!result.ok||!body)throw Error(errorMessage(body,result.status,action));
 return body;
}
async function dropDeviceGrant(){
 try{await deviceSignIn?.remove();}catch{/* Native removal clears the install marker before touching Keychain. */}
}
export async function signIn(email:string,password:string,rememberDevice=false){
 requireConfig();
 if(clearingLocalSignIn)throw Error("Sign-out is still finishing. Try again in a moment.");
 const body=await requestPasswordSession(signal=>fetch(url+"/auth/v1/token?grant_type=password",{method:"POST",headers:authHeaders,body:JSON.stringify({email:email.trim(),password}),signal}));
 // A successful new password login always replaces any previous device enrolment.
 await dropDeviceGrant();
 let enrolledUntil=0;
 if(rememberDevice&&deviceSignIn&&body.refresh_token){
  try{const grant=createDeviceGrant(body.user.id,body.refresh_token);await deviceSignIn.save(JSON.stringify(grant));enrolledUntil=grant.until;}catch{/* Password sign-in still works if Keychain setup is unavailable. */}
 }
 adopt(body,Boolean(enrolledUntil),enrolledUntil||Infinity);
 return Boolean(enrolledUntil);
}
export async function signInWithDevice(){
 requireConfig();
 const device=deviceSignIn;
 if(!device||current||clearingLocalSignIn)throw Error("Use your email and password to sign in.");
 let raw:string|null;
 try{raw=await device.read();}catch{throw Error("iPhone verification didn’t finish. Try again or use your password.");}
 const grant=parseDeviceGrant(raw);
 if(!grant){
  await dropDeviceGrant();
  throw Error("Device sign-in has expired or been removed. Sign in with your password to set it up again.");
 }
 let declined=false;
 let body:Awaited<ReturnType<typeof requestPasswordSession>>;
 try{
  body=await requestPasswordSession(async signal=>{
   const response=await fetch(url+"/auth/v1/token?grant_type=refresh_token",{method:"POST",headers:authHeaders,body:JSON.stringify({refresh_token:grant.refreshToken}),signal});
   declined=response.status===400||response.status===401||response.status===403;
   return response;
  });
 }catch(error){
  if(!declined)throw error;
  await dropDeviceGrant();
  throw Error("Your saved session is no longer valid. Sign in with your password to set it up again.");
 }
 const next=rotateDeviceGrant(grant,body.user.id,body.refresh_token);
 if(!next){
  await dropDeviceGrant();
  void revoke(body.access_token);
  throw Error("Your saved session could not be renewed. Sign in with your password.");
 }
 try{await device.save(JSON.stringify(next));}
 catch{
  await dropDeviceGrant();
  void revoke(body.access_token);
  throw Error("Your iPhone couldn’t securely save the renewed session. Sign in with your password.");
 }
 adopt(body,true,next.until);
}
export async function signUp(details:SignUpDetails){
 const body=await authRequest("signup",{email:details.email.trim(),password:details.password,data:{name:details.name.trim(),role:details.role,company_name:details.companyName.trim()}},"signup");
 if(body.access_token){await dropDeviceGrant();adopt(body);return {needsEmailConfirmation:false};}
 return {needsEmailConfirmation:true};
}
// Provider credentials stay in Supabase. The short-lived verifier lives only in memory.
// The callback contains a single-use authorization code, never a bearer token.
let oauthBusy=false;
export async function signInWithProvider(provider:Provider){
 requireConfig();if(Platform.OS!=="ios"&&Platform.OS!=="android")throw Error("Use the native mobile app for social sign-in.");
 if(oauthBusy)return false;oauthBusy=true;
 try{
  const verifier=Array.from(await Crypto.getRandomBytesAsync(32),b=>b.toString(16).padStart(2,"0")).join("");
  const challenge=base64Url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,verifier,{encoding:Crypto.CryptoEncoding.BASE64}));
  const settings=await fetch(url+"/auth/v1/settings",{headers:{apikey:key}}).then(async r=>r.ok?await r.json():null).catch(()=>null);
  if(settings?.external?.[provider]===false)throw Error((provider==="google"?"Google":"Apple")+" sign-in is not yet enabled on the server. Use email sign-in meanwhile.");
  const authorize=url+"/auth/v1/authorize?provider="+provider+"&redirect_to="+encodeURIComponent(mobileRedirect)+"&code_challenge="+encodeURIComponent(challenge)+"&code_challenge_method=s256";
  const result=await WebBrowser.openAuthSessionAsync(authorize,mobileRedirect);
  if(result.type!=="success")return false;
  const code=createPkceCallback(result.url);
  const body=await authRequest("token?grant_type=pkce",{auth_code:code,code_verifier:verifier},"oauth");
  await dropDeviceGrant();adopt(body);return true;
 }finally{oauthBusy=false;}
}
async function revoke(token:string){
 try{await fetch(url+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token}});}catch{/* Also works offline. */}
}
export function lockWorkspace(){
 if(!current?.deviceUnlock)return false;
 publish(null);return true;
}
export async function signOut(){
 if(clearingLocalSignIn)return;
 clearingLocalSignIn=true;
 const token=current?.token;publish(null);
 try {await dropDeviceGrant();if(native)await SecureStore.deleteItemAsync("in360view.offline.enabled.v1");}
 finally {clearingLocalSignIn=false;if(token)await revoke(token);}
}
