import {test} from "node:test";
import assert from "node:assert/strict";
import {requestPasswordSession,passwordSubmission,pairedPasswordSubmission} from "../lib/password-login.ts";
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


test("paired UIKit AutoFill snapshot preserves password and exact selected credential",async()=>{
 let snapshots=0;const r=await pairedPasswordSubmission(async()=>{snapshots++;return {email:" selected@example.test ",password:" saved password "};});
 assert.deepEqual(r,{email:"selected@example.test",password:" saved password "});
 assert.equal(snapshots,1);
});
test("paired snapshot retries only incomplete field delivery and never combines mismatched selections",async()=>{
 let snapshots=0;const result=await pairedPasswordSubmission(async()=>++snapshots===1?{email:"old@example.test",password:""}:{email:"new@example.test",password:"new password"});
 assert.equal(snapshots,2);assert.deepEqual(result,{email:"new@example.test",password:"new password"});
});
test("paired snapshot rejects incomplete and invalid signup credentials without a login request",async()=>{
 assert.match((await pairedPasswordSubmission(async()=>({email:"saved@example.test",password:""}))).error,/password wasn’t filled/);
 assert.match((await pairedPasswordSubmission(async()=>({email:"",password:"fixture"}))).error,/email address wasn’t filled/);
 assert.ok("error" in await pairedPasswordSubmission(async()=>({email:"saved@example.test",password:"short"}),"Name"));
 await assert.rejects(pairedPasswordSubmission(async()=>{throw Error("native form not ready")}),/native form not ready/);
});

test("iOS login relies on standard paired native AutoFill with local redacted diagnostics",async()=>{
 const {readFile}=await import("node:fs/promises");
 const swift=await readFile(new URL("../modules/device-signin/ios/CredentialFieldModule.swift",import.meta.url),"utf8");
 const screen=await readFile(new URL("../app/sign-in.tsx",import.meta.url),"utf8");
 assert.match(swift,/email\.textContentType = \.username/);
 assert.match(swift,/password\.textContentType = \.password/);
 assert.match(swift,/\[emailLabel, emailRow, passwordLabel, passwordRow\]/);
 assert.doesNotMatch(swift,/performAutoFillAssistedRequests\(|performRequests\(|ASAuthorizationPasswordProvider\(/);
 const diagnostic=swift.slice(swift.indexOf("private func record("),swift.indexOf("func setLabels("));
 assert.match(diagnostic,/email\.hasText/);assert.match(diagnostic,/password\.hasText/);
 assert.doesNotMatch(diagnostic,/email\.text|password\.text|print\(|UserDefaults|URLSession/);
 assert.match(swift,/UIApplication\.willResignActiveNotification/);
 assert.match(swift,/UIApplication\.didBecomeActiveNotification/);
 assert.match(screen,/onLongPress=\{CredentialForm\?showFillDiagnostics/);
 assert.match(screen,/state==="inactive"\)return/);
 assert.doesNotMatch(screen,/Use Apple Passwords|requestApplePassword|savedPasswordLogin/);
 assert.match(screen,/pairedPasswordSubmission\(\(\)=>nativeForm\.current\?\.readCredentials/);
});

const {verifiedSocialProviders,loadSocialProviderAvailability,unavailableSocialProviders,socialProvidersForPlatform}=await import("../lib/social-provider-availability.ts");

test("only strictly enabled Google/Apple booleans show the corresponding social sign-in option",()=>{
 assert.deepEqual(verifiedSocialProviders({external:{google:false,apple:false}}),{google:false,apple:false});
 assert.deepEqual(verifiedSocialProviders({external:{google:true,apple:false}}),{google:true,apple:false});
 assert.deepEqual(verifiedSocialProviders({external:{google:false,apple:true}}),{google:false,apple:true});
 assert.deepEqual(verifiedSocialProviders({external:{google:true,apple:true}}),{google:true,apple:true});
 for(const settings of [null,undefined,{},[],{external:null},{external:[]},{external:{google:"true",apple:1}},{external:{google:"false"}},{external:{facebook:true}}]){
  assert.deepEqual(verifiedSocialProviders(settings),unavailableSocialProviders);
 }
});

test("iOS never shows Google without the verified Apple alternative; Android may show Google alone",()=>{
 for (const platform of ["ios","android"]){
  assert.deepEqual(socialProvidersForPlatform({google:false,apple:false},platform),unavailableSocialProviders);
  assert.deepEqual(socialProvidersForPlatform({google:false,apple:true},platform),{google:false,apple:true});
  assert.deepEqual(socialProvidersForPlatform({google:true,apple:true},platform),{google:true,apple:true});
 }
 assert.deepEqual(socialProvidersForPlatform({google:true,apple:false},"ios"),unavailableSocialProviders);
 assert.deepEqual(socialProvidersForPlatform({google:true,apple:false},"android"),{google:true,apple:false});
 assert.deepEqual(socialProvidersForPlatform({google:true,apple:true},"web"),unavailableSocialProviders);
});

test("social settings lookup fails closed on offline, HTTP failure, malformed JSON and timeout",async()=>{
 assert.deepEqual(await loadSocialProviderAvailability(async()=>Response.json({external:{google:true,apple:false}})),{google:true,apple:false});
 assert.deepEqual(await loadSocialProviderAvailability(async()=>Response.json({external:{google:true,apple:true}},{status:503})),unavailableSocialProviders);
 assert.deepEqual(await loadSocialProviderAvailability(async()=>new Response("not valid JSON")),unavailableSocialProviders);
 assert.deepEqual(await loadSocialProviderAvailability(async()=>{throw Error("offline");}),unavailableSocialProviders);
 let signal;
 assert.deepEqual(await loadSocialProviderAvailability(s=>{signal=s;return new Promise(()=>{});},10),unavailableSocialProviders);
 assert.equal(signal.aborted,true);
 assert.deepEqual(await loadSocialProviderAvailability(async()=>({ok:true,json:()=>new Promise(()=>{})}),10),unavailableSocialProviders);
});

test("optional social controls stay hidden while unverified and social taps recheck before opening OAuth, leaving other login routes independent",async()=>{
 const {readFile}=await import("node:fs/promises");
 const screen=await readFile(new URL("../app/sign-in.tsx",import.meta.url),"utf8");
 const auth=await readFile(new URL("../lib/session.ts",import.meta.url),"utf8");
 assert.match(screen,/useState<SocialProviderAvailability>\(unavailableSocialProviders\)/);
 assert.match(screen,/if\(alive\)setSocialProviders\(result\)/);
 assert.match(screen,/return \(\)=>\{alive=false;\}/);
 assert.match(screen,/\(socialProviders.google\|\|socialProviders.apple\)&&<>/);
 assert.match(screen,/socialProviders.google&&<Pressable/);
 assert.match(screen,/socialProviders.apple&&<Pressable/);
 assert.match(screen,/guard.current\|\|!socialProviders\[p\]/);
 assert.match(screen,/const disabled=!!busy\|\|!authConfigured/);
 assert.match(screen,/!register&&deviceSignIn&&<Pressable/);
 assert.match(screen,/pairedPasswordSubmission\(\(\)=>nativeForm\.current\?\.readCredentials/);
 const social=auth.slice(auth.indexOf("export async function signInWithProvider"),auth.indexOf("async function revoke("));
 assert.ok(social.includes("if(!available[provider])"));
 assert.ok(social.indexOf("await getSocialProviderAvailability()")<social.indexOf("WebBrowser.openAuthSessionAsync"));
 assert.ok(social.indexOf("if(!available[provider])")<social.indexOf("WebBrowser.openAuthSessionAsync"));
 assert.match(auth,/auth\/v1\/settings/);
 assert.match(auth,/cache:"no-store"/);
 assert.match(auth,/socialProvidersForPlatform\(verified,Platform.OS\)/);
 assert.match(social,/onAvailability\?\.\(available\)/);
 assert.match(screen,/signInWithProvider\(p,setSocialProviders\)/);
});
