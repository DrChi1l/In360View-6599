import { test, expect } from "bun:test";
import { generateKeyPairSync, verify } from "node:crypto";
import { EventEmitter } from "node:events";
import { applePushCredentials, appleProviderToken, applePushToken, appleEnquiryPayload, sendAppleEnquiryBatch } from "../src/api/lib/apple-push";

const {privateKey,publicKey}=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
const env={IN360VIEW_APNS_TEAM_ID:"TEAM123456",IN360VIEW_APNS_KEY_ID:"KEY1234567",
 IN360VIEW_APNS_PRIVATE_KEY:privateKey.export({type:"pkcs8",format:"pem"}).toString()};
const token="apns:"+"ab".repeat(32);
test("configuration stays off without a valid APNs key and team",()=>{
 expect(applePushCredentials({})).toBeNull();
 expect(applePushCredentials({...env,IN360VIEW_APNS_PRIVATE_KEY:"not a key"})).toBeNull();
 expect(applePushCredentials(env)).not.toBeNull();
});
test("signs a valid ES256 JWT, reuses it briefly, and rotates before one hour",()=>{
 const c=applePushCredentials(env)!; const now=1_800_000_000_000;
 const t=appleProviderToken(c,now);
 const [h,p,s]=t.split(".");
 expect(JSON.parse(Buffer.from(h,"base64url").toString())).toEqual({alg:"ES256",kid:"KEY1234567"});
 expect(JSON.parse(Buffer.from(p,"base64url").toString())).toEqual({iss:"TEAM123456",iat:now/1000});
 expect(verify("sha256",Buffer.from(h+"."+p),{key:publicKey,dsaEncoding:"ieee-p1363"},Buffer.from(s,"base64url"))).toBe(true);
 expect(appleProviderToken(c,now+1000)).toBe(t);
 expect(appleProviderToken(c,now+3_001_000)).not.toBe(t);
});
test("sends only the fixed enquiry alert over the production APNs request",async()=>{
 const c=applePushCredentials(env)!;
 const sent:{headers:Record<string,string>;body:string}[]=[];
 const connection=new EventEmitter() as EventEmitter&{request:(h:Record<string,string>)=>EventEmitter;destroy:()=>void};
 connection.destroy=()=>{};
 connection.request=headers=>Object.assign(new EventEmitter(),{
  setEncoding:()=>{},destroy:()=>{},
  end(this:EventEmitter,body:string){sent.push({headers,body});queueMicrotask(()=>{
   this.emit("response",{":status":200});this.emit("end");});},
 });
 const connectMock=((origin:string)=>{
  expect(origin).toBe("https://api.push.apple.com");return connection;
 }) as unknown as NonNullable<Parameters<typeof sendAppleEnquiryBatch>[2]>;
 const reply=await sendAppleEnquiryBatch([token,"apns:path/escape"],c,connectMock);
 expect(reply.map(r=>r.status)).toEqual([200,0]);
 expect(sent.length).toBe(1);
 expect(sent[0].headers[":path"]).toBe("/3/device/"+token.slice(5));
 expect(sent[0].headers["apns-push-type"]).toBe("alert");
 expect(sent[0].headers["apns-topic"]).toBe("uk.co.in360view.app");
 expect(sent[0].body).toBe(appleEnquiryPayload);
 expect(JSON.parse(sent[0].body)).toEqual({aps:{alert:{title:"In360View",body:"New inspection enquiry"},sound:"default"},screen:"admin-notifications"});
 expect(applePushToken.test(token+"\n")).toBe(false);
});
