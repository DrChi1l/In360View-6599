import * as SecureStore from "expo-secure-store";
import {deviceSignIn} from "./device-signin";
import {armDeviceUnlockOnReturn} from "./device-launch";
import {createDeviceGrant,parseDeviceGrant,rotateDeviceGrant} from "./device-grant";
import {requestPasswordSession} from "./password-login";
import {createIdleWindow,onNativeInteraction} from "./native-idle";
import { Platform } from "react-native";
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { createPkceCallback, mobileRedirect, base64Url } from "./mobile-auth-flow";
// Access tokens stay memory-only; iOS can opt in to a device-protected refresh grant.
import { useSyncExternalStore } from "react";
import {loadSocialProviderAvailability,socialProvidersForPlatform,unavailableSocialProviders,type SocialProvider,type SocialProviderAvailability} from "./social-provider-availability";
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
 const session=current;if(session?.deviceUnlock)armDeviceUnlockOnReturn();publish(null);
 // An opted-in device locks locally at five minutes. Explicit sign-out still revokes.
 if(session&&!session.deviceUnlock)void revoke(session.token);
});
if(native)onNativeInteraction(()=>idle.touch());
function publish(s:Session|null){
 if(expiry)clearTimeout(expiry);
 current=s;
 if(native){if(s)idle.start();else idle.stop();}
 if(s)expiry=setTimeout(()=>{if(s.deviceUnlock)armDeviceUnlockOnReturn();publish(null);},Math.max(0,s.expiresAt-Date.now()));
 listeners.forEach(fn=>fn());
}
export function useSession(){return useSyncExternalStore(fn=>{listeners.add(fn);return()=>{listeners.delete(fn);};},()=>current,()=>null);}
export function accessToken(){return current&&current.expiresAt>Date.now()&&!(native&&idle.due())?current.token:null;}
export function sessionUserId(){return accessToken()?current?.userId??null:null;}
export function expireSession(){if(native&&idle.check())return;if(current&&!accessToken())publish(null);}
type SignUpDetails={email:string;password:string;name:string;role:"clerk"|"agency"|"landlord";companyName:string};
type Provider=SocialProvider;
const authHeaders={apikey:key,"Content-Type":"application/json"};
function requireConfig(){if(!authConfigured)throw Error("Mobile sign-in is not configured.");}
function adopt(body:any,deviceUnlock=false,deviceDeadline=Infinity,receivedAt=Date.now()){
 if(typeof body.access_token!=="string"||typeof body.user?.id!=="string"||!Number.isFinite(body.expires_in)||body.expires_in<=30)throw Error("Invalid sign-in response.");
 const expiresAt=Math.min(receivedAt+(body.expires_in-15)*1000,deviceDeadline);
 if(expiresAt<=Date.now())throw Error("Your sign-in expired. Please sign in again.");
 publish({token:body.access_token,userId:body.user.id,deviceUnlock,expiresAt});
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
// Disable the refresh session while retaining the account-bound PIN verifier.
// Only a new server-verified full password sign-in can renew it.
async function suspendDeviceGrant(){
 try{await deviceSignIn?.suspend();}catch{await dropDeviceGrant();}
}
export async function signIn(email:string,password:string,setupPasscode?:()=>Promise<string|null>){
 requireConfig();
 if(clearingLocalSignIn)throw Error("Sign-out is still finishing. Try again in a moment.");
 const body=await requestPasswordSession(signal=>fetch(url+"/auth/v1/token?grant_type=password",{method:"POST",headers:authHeaders,body:JSON.stringify({email:email.trim(),password}),signal}));
 const receivedAt=Date.now();
 // Full credentials are verified before touching the protected enrollment.
 // Same-account renewal preserves the existing passcode and biometrics.
 let enrolledUntil=0,setupFailed=false;
 if(setupPasscode&&deviceSignIn&&body.refresh_token){
  let pin:string|null=null;
  try{
   if(await deviceSignIn.canEnroll()){
    const grant=createDeviceGrant(body.user.id,body.refresh_token,receivedAt);
    if(await deviceSignIn.renewAfterPassword(JSON.stringify(grant))){
     enrolledUntil=grant.until;
    }else{
     // No usable enrollment or a different verified account: remove old access.
     await dropDeviceGrant();
     pin=await setupPasscode();
     if(pin){
      await deviceSignIn.saveWithPIN(JSON.stringify(grant),pin);
      enrolledUntil=grant.until;
     }
    }
   }else await dropDeviceGrant();
  }catch{setupFailed=true;await suspendDeviceGrant();}
  finally{pin=null;}
 }else await dropDeviceGrant();
 try{adopt(body,Boolean(enrolledUntil),enrolledUntil||Infinity,receivedAt);}
 catch(error){await dropDeviceGrant();void revoke(body.access_token);throw error;}
 return {enrolled:Boolean(enrolledUntil),setupFailed};
}
export async function signInWithDevice(pin?:string){
 requireConfig();
 const device=deviceSignIn;
 if(!device||current||clearingLocalSignIn)throw Error("Use your email and password to sign in.");
 const result=await (pin===undefined?device.readWithBiometrics():device.readWithPIN(pin)).catch(()=>({status:"unavailable"} as const));
 if(result.status==="incorrect")throw Error("Incorrect passcode. "+result.remaining+" attempts remaining.");
 if(result.status==="locked")throw Error("Too many incorrect passcodes. Sign in with your email and password to set up quick access again.");
 if(result.status==="invalid")throw Error("Enter your six-digit In360View passcode.");
 if(result.status==="expired")throw Error("Quick sign-in has expired. Sign in with your email and password again.");
 if(result.status!=="ok")throw Error(pin===undefined?"Biometric verification didn’t finish. Use your In360View passcode or password.":"Quick access isn’t available. Sign in with your email and password.");
 const grant=parseDeviceGrant(result.grant);
 if(!grant){
  await suspendDeviceGrant();
  throw Error("Device sign-in has expired. Sign in with your email and password again.");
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
  await suspendDeviceGrant();
  throw Error("Your saved session is no longer valid. Sign in with your email and password again.");
 }
 const next=rotateDeviceGrant(grant,body.user.id,body.refresh_token);
 if(!next){
  await dropDeviceGrant();
  void revoke(body.access_token);
  throw Error("Your saved session could not be renewed. Sign in with your password.");
 }
 try{await device.rotate(JSON.stringify(next));}
 catch{
  await suspendDeviceGrant();
  void revoke(body.access_token);
  throw Error("The app couldn’t securely renew quick access. Sign in with your password.");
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
export function getSocialProviderAvailability(){
 if(!authConfigured||!native)return Promise.resolve(unavailableSocialProviders);
 return loadSocialProviderAvailability(signal=>fetch(url+"/auth/v1/settings",{
  headers:{apikey:key,"Cache-Control":"no-cache"},cache:"no-store",signal,
 })).then(verified=>socialProvidersForPlatform(verified,Platform.OS));
}
export async function signInWithProvider(provider:Provider,onAvailability?:(options:SocialProviderAvailability)=>void){
 requireConfig();if(Platform.OS!=="ios"&&Platform.OS!=="android")throw Error("Use the native mobile app for social sign-in.");
 if(oauthBusy)return false;oauthBusy=true;
 try{
  // Re-check on tap as well as at render time. Do not open an OAuth browser
  // if configuration is no longer verified, including network/parse failures.
  const available=await getSocialProviderAvailability();
  onAvailability?.(available);
  if(!available[provider])throw Error((provider==="google"?"Google":"Apple")+" sign-in is unavailable right now. Use email sign-in or try again later.");
  const verifier=Array.from(await Crypto.getRandomBytesAsync(32),b=>b.toString(16).padStart(2,"0")).join("");
  const challenge=base64Url(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,verifier,{encoding:Crypto.CryptoEncoding.BASE64}));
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
 armDeviceUnlockOnReturn();publish(null);return true;
}
export async function signOut(){
 if(clearingLocalSignIn)return;
 clearingLocalSignIn=true;
 const token=current?.token;publish(null);
 try {await dropDeviceGrant();if(native)await SecureStore.deleteItemAsync("in360view.offline.enabled.v1");}
 finally {clearingLocalSignIn=false;if(token)await revoke(token);}
}

