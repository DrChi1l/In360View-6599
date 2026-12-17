import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {createDeviceGrant,parseDeviceGrant,rotateDeviceGrant} from "../lib/device-grant.ts";
import {requestPasswordSession} from "../lib/password-login.ts";

const source=readFileSync(new URL("../lib/session.ts",import.meta.url),"utf8");
const evaluate=new Function("deviceSignIn","createDeviceGrant","parseDeviceGrant","rotateDeviceGrant","requestPasswordSession","SecureStore","Platform","createIdleWindow","onNativeInteraction","fetch","setTimeout","clearTimeout",
 stripTypeScriptTypes(source,{mode:"strip"}).replace(/^import .*;$/gm,"").replace(/^export /gm,"")+
 "\nreturn {signIn,signInWithDevice,signOut,sessionUserId,lockWorkspace};");
function fixture(initial=null){
 let raw=initial, idle;
 const f={requests:[],canSave:true,rejected:false,networkDown:false,user:"clerk",readFails:false};
 const device={
  read:async()=>{if(f.readFails)throw Error("native details");return raw;},
  save:async gr=>{if(!f.canSave)throw Error("Keychain unavailable");raw=gr;},
  remove:async()=>{raw=null;},
 };
 const fetch=async(url,init)=>{
  const action=url.split("/auth/v1/")[1];
  f.requests.push({action,body:JSON.parse(init.body??"null")});
  if(action.startsWith("logout"))return Response.json({});
  if(f.networkDown)throw Error("offline");
  if(f.rejected)return Response.json({error_code:"invalid_credentials"},{status:400});
  return Response.json({access_token:"fixture",expires_in:3600,user:{id:f.user},refresh_token:action.endsWith("refresh_token")?"rotated":"original"});
 };
 const s=evaluate(device,createDeviceGrant,parseDeviceGrant,rotateDeviceGrant,requestPasswordSession,
  {deleteItemAsync:async()=>{}},{OS:"ios"},fn=>{idle=fn;return {start(){},stop(){},due(){return false},check(){return false}};},
  ()=>{},fetch,()=>0,()=>{});
 return {f,s,getRaw:()=>raw,idle:()=>idle()};
}

test("password verifies first; opting in saves no password, five-minute lock can resume, explicit sign-out deletes and revokes",async()=>{
 const {s,f,getRaw,idle}=fixture();
 assert.equal(await s.signIn("clerk@example.test","fictional-password",true),true);
 assert.equal(s.sessionUserId(),"clerk");
 assert.equal(JSON.parse(getRaw()).refreshToken,"original");
 assert.ok(!getRaw().includes("fictional-password"));
 idle();
 assert.equal(s.sessionUserId(),null);
 assert.deepEqual(f.requests.map(r=>r.action),["token?grant_type=password"]);
 await s.signInWithDevice();
 assert.equal(s.sessionUserId(),"clerk");
 assert.equal(JSON.parse(getRaw()).refreshToken,"rotated");
 assert.deepEqual(f.requests[1].body,{refresh_token:"original"});
 await s.signOut();
 assert.equal(s.sessionUserId(),null);assert.equal(getRaw(),null);
 assert.equal(f.requests[2].action,"logout?scope=local");
});
test("non-opted-in sessions are still signed out on idle; password sign-in can replace another account",async()=>{
 const {s,f,getRaw,idle}=fixture(JSON.stringify(createDeviceGrant("another","prior")));
 assert.equal(await s.signIn("clerk@example.test","fixture"),false);
 assert.equal(getRaw(),null);idle();assert.equal(s.sessionUserId(),null);
 assert.equal(f.requests[1].action,"logout?scope=local");
});
test("device cancel or network failure preserves grant; server rejection requires password",async()=>{
 const previous=JSON.stringify(createDeviceGrant("clerk","original"));
 const {s,f,getRaw}=fixture(previous);
 f.readFails=true;await assert.rejects(s.signInWithDevice(),/verification/);
 assert.equal(f.requests.length,0);
 f.readFails=false;f.networkDown=true;
 await assert.rejects(s.signInWithDevice(),/LOGIN-NETWORK/);
 assert.equal(getRaw(),previous);
 f.networkDown=false;f.rejected=true;
 await assert.rejects(s.signInWithDevice(),/no longer valid/);
 assert.equal(getRaw(),null);assert.equal(s.sessionUserId(),null);
});
test("refuses cross-account response; a failed secure write doesn't prevent password sign-in",async()=>{
 const {s,f,getRaw}=fixture(JSON.stringify(createDeviceGrant("unrelated","original")));
 await assert.rejects(s.signInWithDevice(),/could not be renewed/);
 assert.equal(s.sessionUserId(),null);assert.equal(getRaw(),null);
 f.canSave=false;assert.equal(await s.signIn("clerk@example.test","fixture",true),false);
 assert.equal(s.sessionUserId(),"clerk");assert.equal(getRaw(),null);
});
test("grants expire and refresh rotation never extends the original window",()=>{
 const g=createDeviceGrant("clerk","fixture",10000);
 assert.equal(parseDeviceGrant(JSON.stringify(g),g.until),null);
 assert.equal(parseDeviceGrant("not-json",10000),null);
 assert.equal(rotateDeviceGrant(g,"different","next",10001),null);
 assert.equal(rotateDeviceGrant(g,"clerk","next",10001)?.until,g.until);
});

test("saved grant works immediately in a new process, without a five minute wait",async()=>{
 const issued=fixture();
 await issued.s.signIn("clerk@example.test","fixture",true);
 const reopened=fixture(issued.getRaw());
 assert.equal(reopened.s.sessionUserId(),null);
 await reopened.s.signInWithDevice();
 assert.equal(reopened.s.sessionUserId(),"clerk");
 assert.equal(reopened.s.lockWorkspace(),true);
 assert.equal(reopened.s.sessionUserId(),null);
 assert.ok(reopened.getRaw());
 await reopened.s.signInWithDevice();
 assert.equal(reopened.s.sessionUserId(),"clerk");
});
test("30-day deadline is fixed; old seven-day grants stay seven-day grants",()=>{
 const day=864e5, start=Date.now(),g=createDeviceGrant("clerk","fixture",start);
 assert.equal(g.until,start+30*day);
 assert.equal(parseDeviceGrant(JSON.stringify(g),start+29*day)?.userId,"clerk");
 assert.equal(parseDeviceGrant(JSON.stringify(g),start+30*day),null);
 assert.equal(parseDeviceGrant(JSON.stringify(g),start-1),null);
 assert.equal(rotateDeviceGrant(g,"clerk","next",start+29*day)?.until,g.until);
 const old={userId:"clerk",refreshToken:"old",until:start+7*day};
 assert.equal(parseDeviceGrant(JSON.stringify(old),start+6*day)?.until,old.until);
 assert.equal(parseDeviceGrant(JSON.stringify(old),start+8*day),null);
});
test("expired device grant cannot reach the refresh endpoint",async()=>{
 const g=createDeviceGrant("clerk","fixture",Date.now()-31*864e5);
 const {s,f,getRaw}=fixture(JSON.stringify(g));
 await assert.rejects(s.signInWithDevice(),/expired/);
 assert.equal(f.requests.length,0);assert.equal(getRaw(),null);
});
