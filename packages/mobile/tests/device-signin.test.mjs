import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {createDeviceGrant,parseDeviceGrant,rotateDeviceGrant} from "../lib/device-grant.ts";
import {requestPasswordSession} from "../lib/password-login.ts";

const source=readFileSync(new URL("../lib/session.ts",import.meta.url),"utf8");
const evaluate=new Function("deviceSignIn","createDeviceGrant","parseDeviceGrant","rotateDeviceGrant","requestPasswordSession","SecureStore","Platform","createIdleWindow","onNativeInteraction","fetch","setTimeout","clearTimeout","armDeviceUnlockOnReturn",
 stripTypeScriptTypes(source,{mode:"strip"}).replace(/^import .*;$/gm,"").replace(/^export /gm,"")+
 "\nreturn {signIn,signInWithDevice,signOut,sessionUserId,lockWorkspace};");
function fixture(initial=null){
 let raw=initial, idle,pinVerifier=initial?"736195":null,failures=0,armed=0;
 const f={requests:[],canSave:true,rejected:false,networkDown:false,user:"clerk",readFails:false};
 const device={
  canEnroll:async()=>true,
  renewAfterPassword:async gr=>{
   if(!raw||JSON.parse(raw).userId!==JSON.parse(gr).userId)return false;
   if(!f.canSave)throw Error("Keychain unavailable");
   raw=gr;failures=0;return true;
  },
  suspend:async()=>{if(raw)raw=JSON.stringify({userId:JSON.parse(raw).userId,until:0});},
  readWithBiometrics:async()=>{if(f.readFails)throw Error("native details");return raw?{status:"ok",grant:raw}:{status:"expired"};},
  readWithPIN:async pin=>{if(!raw)return {status:"expired"};if(pin!==pinVerifier){if(++failures>=5){raw=null;pinVerifier=null;return {status:"locked"};}return {status:"incorrect",remaining:5-failures};}failures=0;return {status:"ok",grant:raw};},
  saveWithPIN:async (gr,pin)=>{if(!f.canSave)throw Error("Keychain unavailable");raw=gr;pinVerifier=pin;failures=0;},
  rotate:async gr=>{if(!f.canSave)throw Error("Keychain unavailable");raw=gr;},
  remove:async()=>{raw=null;pinVerifier=null;failures=0;},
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
  ()=>{},fetch,()=>0,()=>{},()=>{armed++;});
 return {f,s,getRaw:()=>raw,idle:()=>idle(),armed:()=>armed};
}

test("password verifies first; app passcode setup saves no password, five-minute lock arms quick access, explicit sign-out deletes and revokes",async()=>{
 const {s,f,getRaw,idle,armed}=fixture();
 assert.deepEqual(await s.signIn("clerk@example.test","fictional-password",async()=>{assert.equal(f.requests.length,1);return "736195";}),{enrolled:true,setupFailed:false});
 assert.equal(s.sessionUserId(),"clerk");
 assert.equal(JSON.parse(getRaw()).refreshToken,"original");
 assert.ok(!getRaw().includes("fictional-password"));
 idle();
 assert.equal(armed(),1);assert.equal(s.sessionUserId(),null);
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
 assert.deepEqual(await s.signIn("clerk@example.test","fixture"),{enrolled:false,setupFailed:false});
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
 assert.equal(JSON.parse(getRaw()).until,0);assert.equal(JSON.parse(getRaw()).refreshToken,undefined);assert.equal(s.sessionUserId(),null);
});
test("refuses cross-account response; a failed secure write doesn't prevent password sign-in",async()=>{
 const {s,f,getRaw}=fixture(JSON.stringify(createDeviceGrant("unrelated","original")));
 await assert.rejects(s.signInWithDevice(),/could not be renewed/);
 assert.equal(s.sessionUserId(),null);assert.equal(getRaw(),null);
 f.canSave=false;assert.deepEqual(await s.signIn("clerk@example.test","fixture",async()=>"736195"),{enrolled:false,setupFailed:true});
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
 await issued.s.signIn("clerk@example.test","fixture",async()=>"736195");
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
 assert.equal(f.requests.length,0);assert.equal(JSON.parse(getRaw()).until,0);assert.equal(JSON.parse(getRaw()).refreshToken,undefined);
});


test("app PIN can unlock a remembered account without phone passcode or password; five wrong attempts require full login",async()=>{
 const {s,f,getRaw,idle}=fixture();await s.signIn("clerk@example.test","fixture",async()=>"736195");idle();
 await assert.rejects(s.signInWithDevice("000000"),/4 attempts/);assert.equal(f.requests.length,1);
 await s.signInWithDevice("736195");assert.equal(s.sessionUserId(),"clerk");idle();
 for(let i=0;i<4;i++)await assert.rejects(s.signInWithDevice("000000"),/attempts remaining/);
 await assert.rejects(s.signInWithDevice("000000"),/Too many incorrect/);assert.equal(getRaw(),null);assert.equal(s.sessionUserId(),null);assert.equal(f.requests.length,2);
});
test("rejecting the full password never prompts for PIN; skipping setup never remembers an account",async()=>{
 const {s,f,getRaw}=fixture();let prompts=0;f.rejected=true;await assert.rejects(s.signIn("clerk@example.test","wrong",async()=>{prompts++;return "736195";}),/LOGIN-CREDENTIALS/);assert.equal(prompts,0);
 f.rejected=false;assert.deepEqual(await s.signIn("clerk@example.test","fixture",async()=>{prompts++;return null;}),{enrolled:false,setupFailed:false});assert.equal(prompts,1);assert.equal(getRaw(),null);
});

test("same-account full password sign-in keeps the enrolled PIN rather than prompting again",async()=>{
 const {s,f,getRaw,idle}=fixture(JSON.stringify(createDeviceGrant("clerk","original")));
 let prompts=0;
 const result=await s.signIn("clerk@example.test","fixture",async()=>{prompts++;return "987123"});
 assert.deepEqual(result,{enrolled:true,setupFailed:false});assert.equal(prompts,0);
 assert.equal(JSON.parse(getRaw()).userId,"clerk");
 idle();await s.signInWithDevice("736195");assert.equal(s.sessionUserId(),"clerk");
});
test("expired renewal requires a verified password, preserves PIN, and starts a fresh 30-day window",async()=>{
 const {s,f,getRaw,idle}=fixture(JSON.stringify(createDeviceGrant("clerk","expired-token",Date.now()-31*864e5)));
 await assert.rejects(s.signInWithDevice(),/expired/);assert.equal(f.requests.length,0);
 let prompts=0;f.rejected=true;
 await assert.rejects(s.signIn("clerk@example.test","bad",async()=>{prompts++;return "987123"}),/LOGIN-CREDENTIALS/);
 assert.equal(JSON.parse(getRaw()).refreshToken,undefined);assert.equal(prompts,0);
 f.rejected=false;
 await s.signIn("clerk@example.test","fixture",async()=>{prompts++;return "987123"});
 const renewed=JSON.parse(getRaw());assert.equal(renewed.until-renewed.issuedAt,30*864e5);assert.equal(prompts,0);
 idle();await s.signInWithDevice("736195");assert.equal(s.sessionUserId(),"clerk");
});
test("another verified account gets a fresh enrollment and cannot use the previous PIN",async()=>{
 const {s,f,getRaw,idle}=fixture(JSON.stringify(createDeviceGrant("old","old-token")));
 let prompts=0;await s.signIn("clerk@example.test","fixture",async()=>{prompts++;return "987123"});
 assert.equal(prompts,1);assert.equal(JSON.parse(getRaw()).userId,"clerk");idle();
 await assert.rejects(s.signInWithDevice("736195"),/Incorrect passcode/);
 await s.signInWithDevice("987123");assert.equal(s.sessionUserId(),"clerk");
});
test("renewal write failure fails closed without asking to recreate the passcode",async()=>{
 const {s,f,getRaw,idle}=fixture(JSON.stringify(createDeviceGrant("clerk","prior")));
 let prompts=0;f.canSave=false;
 assert.deepEqual(await s.signIn("clerk@example.test","fixture",async()=>{prompts++;return "987123"}),{enrolled:false,setupFailed:true});
 assert.equal(prompts,0);assert.equal(JSON.parse(getRaw()).until,0);assert.equal(JSON.parse(getRaw()).refreshToken,undefined);
 idle();assert.equal(s.sessionUserId(),null);
 await assert.rejects(s.signInWithDevice(),/expired/);assert.equal(f.requests.filter(r=>r.action.includes("refresh_token")).length,0);
});
