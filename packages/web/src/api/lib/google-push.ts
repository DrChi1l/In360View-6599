import { createPrivateKey, sign, type KeyObject } from "node:crypto";

export const googlePushToken=/^fcm:[A-Za-z0-9_:\-]{20,500}(?![\s\S])/;
const oauthEndpoint="https://oauth2.googleapis.com/token";
const scope="https://www.googleapis.com/auth/firebase.messaging";
type Credentials={projectId:string; clientEmail:string; keyId:string; key:KeyObject};
let parsed:{ json:string; credentials:Credentials }|undefined;
let accessCache:{ credentials:Credentials; token:string; expiresAt:number }|undefined;
let pending:{ credentials:Credentials; token:Promise<string> }|undefined;

export function googlePushCredentials(env=process.env):Credentials|null {
 const json=env.IN360VIEW_FCM_SERVICE_ACCOUNT_JSON?.trim()??"";
 if(!json)return null;
 if(parsed?.json===json)return parsed.credentials;
 try {
  const a=JSON.parse(json);
  if(a.type!=="service_account"||!/^([a-z][a-z0-9-]{4,28}[a-z0-9])$/.test(a.project_id)||
    typeof a.client_email!=="string"||!/^[a-z0-9_.+-]+@[a-z0-9.-]+\.iam\.gserviceaccount\.com$/.test(a.client_email)||
    typeof a.private_key_id!=="string"||!/^[0-9a-f]{40}$/.test(a.private_key_id)||typeof a.private_key!=="string")return null;
  const key=createPrivateKey(a.private_key);
  if(key.asymmetricKeyType!=="rsa"||(key.asymmetricKeyDetails?.modulusLength??0)<2048)return null;
  const credentials={projectId:a.project_id,clientEmail:a.client_email,keyId:a.private_key_id,key};
  parsed={json,credentials};return credentials;
 }catch{return null;}
}
export function googleOAuthAssertion(credentials:Credentials,now=Date.now()){
 const iat=Math.floor(now/1000);
 const b64=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString("base64url");
 const body=b64({alg:"RS256",typ:"JWT",kid:credentials.keyId})+"."+b64({
  iss:credentials.clientEmail,scope,aud:oauthEndpoint,iat,exp:iat+3600,
 });
 return body+"."+sign("RSA-SHA256",Buffer.from(body),credentials.key).toString("base64url");
}

async function oauth(credentials:Credentials,transport:typeof fetch):Promise<string>{
 if(accessCache?.credentials===credentials&&Date.now()<accessCache.expiresAt)return accessCache.token;
 if(pending?.credentials===credentials)return pending.token;
 const token=(async()=>{
  const result=await transport(oauthEndpoint,{
   method:"POST",body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:googleOAuthAssertion(credentials)}),
   signal:AbortSignal.timeout(2400),redirect:"error",
  });
  if(!result.ok)throw Error("Google OAuth rejected the alert sender");
  const json=await result.json() as {access_token?:string;expires_in?:number}|null;
  if(!json||typeof json.access_token!=="string"||!json.access_token||typeof json.expires_in!=="number")throw Error("Invalid Google OAuth response");
  accessCache={credentials,token:json.access_token,expiresAt:Date.now()+Math.max(0,Math.min(3600,json.expires_in)-60)*1000};
  return json.access_token;
 })();
 pending={credentials,token};
 try{return await token;}finally{if(pending?.token===token)pending=undefined;}
}

export function googleEnquiryMessage(token:string){
 return {message:{
  token:token.slice(4),
  notification:{title:"In360View",body:"New inspection enquiry"},
  data:{screen:"admin-notifications"},
  android:{priority:"HIGH",ttl:"3600s",notification:{channel_id:"admin-updates",sound:"default",visibility:"PRIVATE"}},
 }};
}

export async function sendGoogleEnquiryBatch(tokens:string[],credentials:Credentials,transport=fetch){
 const eligible=tokens.filter(t=>googlePushToken.test(t));
 if(!eligible.length)return [];
 const access=await oauth(credentials,transport);
 const deadline=AbortSignal.timeout(2700);
 const endpoint="https://fcm.googleapis.com/v1/projects/"+credentials.projectId+"/messages:send";
 const results:{token:string;status:number;unregistered:boolean}[]=[];
 // Keep concurrent connections bounded. The shared deadline caps request time
 // even if the project has many registered test devices.
 let cursor=0;
 await Promise.all(Array.from({length:Math.min(12,eligible.length)},async()=>{
  while(cursor<eligible.length&&!deadline.aborted){
   const token=eligible[cursor++];
   try{
    const result=await transport(endpoint,{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},
      body:JSON.stringify(googleEnquiryMessage(token)),signal:deadline,redirect:"error"});
    let unregistered=false;
    if(result.status===404){
     const body=await result.json().catch(()=>null) as {error?:{details?:{["@type"]?:string;errorCode?:string}[]}}|null;
     unregistered=Array.isArray(body?.error?.details)&&body.error.details.some(d=>d?.["@type"]==="type.googleapis.com/google.firebase.fcm.v1.FcmError"&&d.errorCode==="UNREGISTERED");
    }
    if(result.status===401&&accessCache?.token===access)accessCache=undefined;
    results.push({token,status:result.status,unregistered});
   }catch{results.push({token,status:0,unregistered:false});}
  }
 }));
 return results;
}
