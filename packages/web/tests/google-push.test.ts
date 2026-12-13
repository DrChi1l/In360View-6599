import { test, expect } from "bun:test";
import { generateKeyPairSync, verify } from "node:crypto";
import { googlePushCredentials, googlePushToken, googleOAuthAssertion, sendGoogleEnquiryBatch } from "../src/api/lib/google-push";

const keys=generateKeyPairSync("rsa",{modulusLength:2048});
const json={
 type:"service_account",project_id:"in360view-test",client_email:"push@in360view-test.iam.gserviceaccount.com",
 private_key_id:"0".repeat(40),private_key:keys.privateKey.export({type:"pkcs8",format:"pem"}).toString(),
};
test("configuration is disabled unless the sender credential is valid",()=>{
 expect(googlePushCredentials({})).toBeNull();
 expect(googlePushCredentials({IN360VIEW_FCM_SERVICE_ACCOUNT_JSON:JSON.stringify({...json,project_id:"../unsafe"})})).toBeNull();
 expect(googlePushCredentials({IN360VIEW_FCM_SERVICE_ACCOUNT_JSON:JSON.stringify(json)})).not.toBeNull();
});
test("Google assertion is signed correctly and scoped to Firebase messaging",()=>{
 const c=googlePushCredentials({IN360VIEW_FCM_SERVICE_ACCOUNT_JSON:JSON.stringify(json)})!;
 const [h,p,s]=googleOAuthAssertion(c,1_800_000_000_000).split(".");
 const data=JSON.parse(Buffer.from(p,"base64url").toString());
 expect(data).toEqual({iss:json.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:1800000000,exp:1800003600});
 expect(verify("RSA-SHA256",Buffer.from(h+"."+p),keys.publicKey,Buffer.from(s,"base64url"))).toBe(true);
});
test("registered phones get only the generic enquiry payload; only explicit UNREGISTERED prunes",async()=>{
 const c=googlePushCredentials({IN360VIEW_FCM_SERVICE_ACCOUNT_JSON:JSON.stringify(json)})!;
 const targets=["fcm:abc:"+"T".repeat(180),"fcm:abc:"+"U".repeat(180),"fcm:abc:"+"Q".repeat(180)];
 const calls:{url:string;body:unknown}[]=[];
 const transport=(async(u:string,opts:RequestInit)=>{
  if(u==="https://oauth2.googleapis.com/token"){
   calls.push({url:u,body:opts.body});return Response.json({access_token:"mock",expires_in:3600});
  }
  const body=JSON.parse(String(opts.body));calls.push({url:u,body});
  const token=body.message.token;
  if(token.endsWith("U"))return Response.json({error:{details:[{"@type":"type.googleapis.com/google.firebase.fcm.v1.FcmError",errorCode:"UNREGISTERED"}]}},{status:404});
  if(token.endsWith("Q"))return Response.json({error:{status:"NOT_FOUND"}},{status:404});
  return Response.json({name:"projects/mock/messages/mock"});
 }) as typeof fetch;
 const replies=await sendGoogleEnquiryBatch([...targets,"apns:"+"a".repeat(64),"fcm:invalid/route"],c,transport);
 expect(calls.length).toBe(4);
 expect(calls[1].url).toBe("https://fcm.googleapis.com/v1/projects/in360view-test/messages:send");
 expect(calls[1].body).toEqual({message:{token:targets[0].slice(4),notification:{title:"In360View",body:"New inspection enquiry"},
  data:{screen:"admin-notifications"},android:{priority:"HIGH",ttl:"3600s",notification:{channel_id:"admin-updates",sound:"default",visibility:"PRIVATE"}}}});
 expect(replies.filter(r=>r.unregistered).map(r=>r.token)).toEqual([targets[1]]);
 expect(googlePushToken.test(targets[0]+"\n")).toBe(false);
});
