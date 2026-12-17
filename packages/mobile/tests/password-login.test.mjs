import {test} from "node:test";
import assert from "node:assert/strict";
import {requestPasswordSession,passwordSubmission} from "../lib/password-login.ts";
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
