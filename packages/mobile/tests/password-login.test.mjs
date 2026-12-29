import {test} from "node:test";
import assert from "node:assert/strict";
import {requestPasswordSession,passwordSubmission,nativePasswordSubmission,savedPasswordSignIn} from "../lib/password-login.ts";
const reply=(body,status=200)=>async()=>Response.json(body,{status});
test("passes through only the valid session fields", async()=>{
 const session={access_token:"fictional",user:{id:"clerk-test"},expires_in:3600};
 assert.deepEqual(await requestPasswordSession(reply({...session,refresh_token:"fictional-refresh",user:{...session.user,email:"private@example.test"},extra:"ignored"})),{...session,refresh_token:"fictional-refresh"});
});
test("distinguishes rejection, service failure and invalid session", async()=>{
 await assert.rejects(requestPasswordSession(reply({error_code:"invalid_credentials"},400)),/LOGIN-CREDENTIALS/);
 await assert.rejects(requestPasswordSession(reply({error_code:"email_not_confirmed"},400)),/LOGIN-CONFIRM/);
 await assert.rejects(requestPasswordSession(reply({},429)),/LOGIN-LIMIT/);
 await assert.rejects(requestPasswordSession(reply({},503)),/LOGIN-SERVICE/);
 await assert.rejects(requestPasswordSession(reply({access_token:"fictional",expires_in:3600})),/LOGIN-SESSION/);
});
test("bounds both transport and response and never prints native error details", async()=>{
 await assert.rejects(requestPasswordSession(async()=>{throw Error("sensitive fixture")}),e=>e.message.includes("LOGIN-NETWORK")&&!e.message.includes("sensitive fixture"));
 let signal;
 await assert.rejects(requestPasswordSession(s=>{signal=s;return new Promise(()=>{});},10),/LOGIN-TIMEOUT/);
 assert.equal(signal.aborted,true);
});

test("takes the latest native password at keyboard submit and preserves password whitespace",()=>{
 const field={email:" clerk@example.test ",password:"stale"};
 assert.deepEqual(passwordSubmission(field," fresh value "),{email:"clerk@example.test",password:" fresh value "});
 assert.deepEqual(passwordSubmission(field),{email:"clerk@example.test",password:"stale"});
 assert.deepEqual(passwordSubmission(field,""),{error:"Enter your email address and password."});
 assert.ok("error" in passwordSubmission(field,undefined,"Clerk"));
});


test("system-autofilled credentials are read directly, with no JS text events",async()=>{
 let emailReads=0,passwordReads=0;
 const r=await nativePasswordSubmission(async()=>{emailReads++;return " saved@example.test ";},async()=>{passwordReads++;return " saved password ";});
 assert.deepEqual(r,{email:"saved@example.test",password:" saved password "});
 assert.equal(emailReads,1);assert.equal(passwordReads,1);
});
test("native snapshot refuses empty or unavailable values and respects signup validation",async()=>{
 assert.ok("error" in await nativePasswordSubmission(async()=>"saved@example.test",async()=>""));
 assert.ok("error" in await nativePasswordSubmission(async()=>"saved@example.test",async()=>"short","Clerk"));
 await assert.rejects(nativePasswordSubmission(async()=>{throw Error("native view not ready");},async()=>"fixture"),/native view not ready/);
});

test("a delayed system autofill is read again before submitting",async()=>{
 let emailReads=0,passwordReads=0;
 const r=await nativePasswordSubmission(async()=>++emailReads===1?"":"saved@example.test",async()=>++passwordReads===1?"":"fixture saved password");
 assert.deepEqual(r,{email:"saved@example.test",password:"fixture saved password"});
 assert.equal(emailReads,2);assert.equal(passwordReads,2);
});
test("partial native autofill gives a specific error, not a server login attempt",async()=>{
 const result=await nativePasswordSubmission(async()=>"saved@example.test",async()=>"");
 assert.match(result.error,/password wasn’t filled/);
});


test("explicit Apple Passwords picker submits the selected exact credential once",async()=>{
 let picks=0;const verified=[];
 assert.equal(await savedPasswordSignIn(async()=>{picks++;return {status:"ok",email:" clerk@example.test ",password:" saved password "};},async input=>{verified.push(input);}),true);
 assert.equal(picks,1);assert.deepEqual(verified,[{email:"clerk@example.test",password:" saved password "}]);
});
test("cancelled, unavailable, and invalid Apple Passwords results never reach verification",async()=>{
 let verified=0;const verify=async()=>{verified++;};
 assert.equal(await savedPasswordSignIn(async()=>({status:"cancelled"}),verify),false);
 await assert.rejects(savedPasswordSignIn(async()=>({status:"unavailable"}),verify),/couldn’t provide a saved login/);
 await assert.rejects(savedPasswordSignIn(async()=>({status:"ok",email:"",password:"fixture"}),verify),/Enter your email/);
 assert.equal(verified,0);
});
test("selected password still requires server acceptance and is never retried",async()=>{
 let verified=0;await assert.rejects(savedPasswordSignIn(async()=>({status:"ok",email:"clerk@example.test",password:"fixture"}),async()=>{verified++;throw Error("LOGIN-CREDENTIALS")}),/LOGIN-CREDENTIALS/);assert.equal(verified,1);
});
