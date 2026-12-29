export function passwordSubmission(latest:{email:string;password:string},nativePassword?:string,signupName?:string):{email:string;password:string}|{error:string}{
 const email=latest.email.trim(),password=nativePassword??latest.password;
 if(!/^\S+@\S+\.\S+$/.test(email)||!password)return {error:"Enter your email address and password."};
 if(signupName!==undefined&&(!signupName.trim()||password.length<8))return {error:"Enter your name and a password of at least 8 characters."};
 return {email,password};
}
type AuthBody = { error_code?: unknown; code?: unknown; access_token?: unknown; user?: {id?: unknown}; expires_in?: unknown; refresh_token?: unknown };
type PasswordSession = { access_token: string; user: {id: string}; expires_in: number; refresh_token?: string };
export async function requestPasswordSession(request:(signal:AbortSignal)=>Promise<Response>, timeout=15000):Promise<PasswordSession> {
 const abort=new AbortController();
 let timer:ReturnType<typeof setTimeout>|undefined;
 try {
  return await Promise.race([new Promise<never>((_,reject)=>{
   timer=setTimeout(()=>{reject(Error("Sign-in timed out. Check your connection and try again. (LOGIN-TIMEOUT)"));abort.abort();},timeout);
  }), (async()=>{
   let response:Response;
   try { response=await request(abort.signal); }
   catch { throw Error("Couldn’t connect to sign in. Check your connection and try again. (LOGIN-NETWORK)"); }
   const body:AuthBody|null=await response.json().catch(()=>null);
   const code=body?.error_code??body?.code;
   if(response.status===429)throw Error("Too many attempts. Wait a minute and try again. (LOGIN-LIMIT)");
   if(response.status>=500)throw Error("Sign-in is temporarily unavailable. Try again shortly. (LOGIN-SERVICE)");
   if(!response.ok){
    if(code==="invalid_credentials")throw Error("The email or password wasn’t accepted. (LOGIN-CREDENTIALS)");
    if(code==="email_not_confirmed")throw Error("Confirm your email address first, then sign in. (LOGIN-CONFIRM)");
    throw Error("The sign-in service declined the request. (LOGIN-REJECTED)");
   }
   if(typeof body?.access_token!=="string"||!body.access_token||typeof body.user?.id!=="string"||!body.user.id||typeof body.expires_in!=="number"||!Number.isFinite(body.expires_in)||body.expires_in<=30)throw Error("Sign-in did not return a usable session. (LOGIN-SESSION)");
   return {access_token:body.access_token,user:{id:body.user.id},expires_in:body.expires_in,...(typeof body.refresh_token==="string"&&body.refresh_token?{refresh_token:body.refresh_token}:{})};
  })()]);
 } finally { if(timer!==undefined)clearTimeout(timer); }
}


// A system password picker can fill both UIKit fields even if JS never receives
// the edit callbacks. Take the current native values exactly once at submit.
export async function nativePasswordSubmission(email:()=>Promise<string>,password:()=>Promise<string>,signupName?:string){
 let [nativeEmail,nativePassword]=await Promise.all([email(),password()]);
 // During an iOS Passwords picker transition, UIKit may populate the fields
 // on a subsequent main-queue turn. Retry the snapshot only when incomplete;
 // never retry authentication or replace a manually entered credential.
 if(!nativeEmail.trim()||!nativePassword){
  await new Promise(resolve=>setTimeout(resolve,150));
  [nativeEmail,nativePassword]=await Promise.all([email(),password()]);
 }
 if(!nativeEmail.trim()&&!nativePassword)return {error:"Your email and password are empty. Select your saved login in Passwords or enter both details."};
 if(!nativeEmail.trim())return {error:"Your email address wasn’t filled. Select your saved login from the email field or enter your email."};
 if(!nativePassword)return {error:"Your password wasn’t filled. Select your saved login from the password field or enter your password."};
 return passwordSubmission({email:nativeEmail,password:nativePassword},undefined,signupName);
}

export type SavedPasswordResult={status:"ok";email:string;password:string}|{status:"cancelled"|"unavailable"};

// Called only after an explicit tap on the Apple Passwords button, and only
// the credential returned from Apple's authenticated selection is accepted.
// A cancellation or unavailable credential never triggers a network request.
export async function savedPasswordSignIn(pick:()=>Promise<SavedPasswordResult>,verify:(input:{email:string;password:string})=>Promise<void>){
 const selected=await pick();
 if(selected.status==="cancelled")return false;
 if(selected.status!=="ok")throw Error("Apple Passwords couldn’t provide a saved login. Use the email and password fields to try again.");
 const input=passwordSubmission({email:selected.email,password:selected.password});
 if("error" in input)throw Error(input.error);
 await verify(input);
 return true;
}
