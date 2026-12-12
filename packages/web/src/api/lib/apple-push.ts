import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { connect } from "node:http2";

export const applePushToken=/^apns:(?:[a-f0-9]{2}){16,75}(?![\s\S])/;
const bundleId="uk.co.in360view.app";
const origin="https://api.push.apple.com";
type Credentials={teamId:string; keyId:string; key:KeyObject};
let cached: { teamId:string; keyId:string; pem:string; credentials:Credentials; issuedAt:number; jwt:string } | undefined;

export function applePushCredentials(env=process.env):Credentials|null {
 const teamId=env.IN360VIEW_APNS_TEAM_ID?.trim()??"";
 const keyId=env.IN360VIEW_APNS_KEY_ID?.trim()??"";
 const pem=env.IN360VIEW_APNS_PRIVATE_KEY?.trim().replace(/\\n/g,"\n")??"";
 if(!/^[A-Z0-9]{10}$/.test(teamId)||!/^[A-Z0-9]{10}$/.test(keyId)||!pem.startsWith("-----BEGIN PRIVATE KEY-----"))return null;
 if(cached?.teamId===teamId&&cached.keyId===keyId&&cached.pem===pem)return cached.credentials;
 try {
  const key=createPrivateKey(pem);
  if(key.asymmetricKeyType!=="ec"||key.asymmetricKeyDetails?.namedCurve!=="prime256v1")return null;
  const credentials={teamId,keyId,key};
  cached={teamId,keyId,pem,credentials,issuedAt:0,jwt:""};
  return credentials;
 } catch {return null;}
}
export function appleProviderToken(credentials:Credentials,now=Date.now()) {
 const iat=Math.floor(now/1000);
 if(cached?.credentials===credentials&&cached.jwt&&iat>=cached.issuedAt&&iat-cached.issuedAt<3000)return cached.jwt;
 const b64=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString("base64url");
 const body=b64({alg:"ES256",kid:credentials.keyId})+"."+b64({iss:credentials.teamId,iat});
 const signature=sign("sha256",Buffer.from(body),{key:credentials.key,dsaEncoding:"ieee-p1363"});
 const jwt=body+"."+signature.toString("base64url");
 if(cached?.credentials===credentials){cached.jwt=jwt;cached.issuedAt=iat;}
 return jwt;
}

export const appleEnquiryPayload=JSON.stringify({
 aps:{alert:{title:"In360View",body:"New inspection enquiry"},sound:"default"},
 screen:"admin-notifications",
});
type Reply={status:number;reason?:string;invalidatedAt?:number};

export async function sendAppleEnquiryBatch(tokens:string[],credentials:Credentials,open=connect):Promise<Reply[]> {
 if(!tokens.length)return [];
 const jwt=appleProviderToken(credentials);
 const session=open(origin);
 const fail={status:0};
 session.on("error",()=>{session.destroy();});
 try {
  return await Promise.all(tokens.map(token=>new Promise<Reply>(resolve=>{
   if(!applePushToken.test(token)){resolve(fail);return;}
   let timer:ReturnType<typeof setTimeout>|undefined;
   const finish=(result:Reply)=>{if(timer)clearTimeout(timer);resolve(result);};
   try {
    const request=session.request({
     ":method":"POST",":path":"/3/device/"+token.slice(5),authorization:"bearer "+jwt,
     "apns-topic":bundleId,"apns-push-type":"alert","apns-priority":"10",
     "apns-expiration":String(Math.floor(Date.now()/1000)+3600),"content-type":"application/json",
    });
    timer=setTimeout(()=>{finish(fail);request.destroy();},2500);
    let status=0,body="";
    request.on("response",headers=>{status=Number(headers[":status"])||0;});
    request.setEncoding("utf8");
    request.on("data",chunk=>{if(body.length+chunk.length<=4096)body+=chunk;});
    request.on("error",()=>finish(fail));
    request.on("close",()=>finish(fail));
    request.on("end",()=>{
     let data:{reason?:string;timestamp?:number}={};
     try {if(body)data=JSON.parse(body)??{};}catch {}
     const invalidatedAt=typeof data.timestamp==="number"&&Number.isSafeInteger(data.timestamp)&&data.timestamp>0&&data.timestamp<Date.now()+60000?data.timestamp:undefined;
     finish({status,reason:data.reason,invalidatedAt});
    });
    request.end(appleEnquiryPayload);
   } catch {finish(fail);}
  })));
 } finally {session.destroy();}
}
