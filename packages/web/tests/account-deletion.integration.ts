import { expect, mock, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { AppRouterClient } from "../src/api";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { eq } from "drizzle-orm";
import { openAppleRefreshToken } from "../src/api/lib/apple-account-revocation";
import * as schema from "../src/api/database/schema";

const a="00000000-0000-4000-8000-000000000001", b="00000000-0000-4000-8000-000000000002", o="00000000-0000-4000-8000-000000000003";
const pg=new PGlite(), db=drizzle(pg,{schema});
const outgoing:{to:string;subject:string;text?:string}[]=[];
let failMail=false;
mock.module("../src/api/database",()=>({db}));
mock.module("../src/api/lib/supabase-auth",()=>({
 verifyAccessToken: async (headers:Headers)=>{
  const id=headers.get("authorization")?.slice(7);
  return id&&[a,b,o].includes(id)?{id,email:id+"@example.test",requestedRole:"clerk"}:null;
 }
}));
mock.module("../src/api/lib/email",()=>({
 emailConfigured:()=>true, NOTIFY_EMAIL:"operations@example.test", emailShell:()=>"",
 notify:async (message:{to:string;subject:string;text?:string})=>{outgoing.push(message);return {sent:true};},
 sendEmail:async (message:{to:string;subject:string;text?:string})=>{if(failMail)throw new Error("Fixture mail failure");outgoing.push(message);return {id:"fixture-receipt"};},
}));
test("requests are private, idempotent and non-destructive; operator completion requires actual login removal and an accepted email",async()=>{
 try{
  process.env.ADMIN_EMAILS=o+"@example.test";
  process.env.ACCOUNT_DELETION_ENABLED="0";
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users(id uuid primary key);
    create table auth.identities(user_id uuid not null references auth.users on delete cascade, provider text not null, provider_id text not null);
    create table profiles(id uuid primary key references auth.users on delete cascade,email text,name text,report_logo text,company_name text,phone text,role text,disabled bool,created_at timestamp,updated_at timestamp);
    create table evidence(id text primary key, owner uuid not null);
    insert into auth.users values ('${a}'),('${b}'),('${o}');
    insert into profiles (id,email,name,role,disabled) values ('${a}','${a}@example.test','Owner','clerk',false),('${b}','${b}@example.test','Ordinary admin','admin',false),('${o}','${o}@example.test','Operator','admin',false);
    insert into evidence values ('signed report fixture','${a}'),('other workspace fixture','${b}');
    insert into auth.identities values ('${a}','apple','fixture-apple-subject');
  `);
  await pg.exec(await Bun.file(new URL("../drizzle/0031_account_deletion_requests.sql",import.meta.url)).text());
  await pg.exec(await Bun.file(new URL("../drizzle/0035_apple_account_revocation.sql",import.meta.url)).text());
  const {createApp}=await import("../src/api/__core/app");
  const {accountDeletion}=await import("../src/api/routes/account-deletion");
  const {captureAppleRevocationToken}=await import("../src/api/routes/apple-account-revocation");
  const app=createApp({accountDeletion});
  app.post("/api/app/apple-revocation-token",captureAppleRevocationToken);
  // All Apple API interactions are fictional and limited to this process.
  const fixtureConfig={clientId:"com.example.fixture",clientSecret:"fixture.fake.jwt",encryptionKey:Buffer.alloc(32,0x41)};
  process.env.APPLE_REVOCATION_CLIENT_ID=fixtureConfig.clientId;
  process.env.APPLE_REVOCATION_CLIENT_SECRET=fixtureConfig.clientSecret;
  process.env.APPLE_REVOCATION_ENCRYPTION_KEY=fixtureConfig.encryptionKey.toString("hex");
  const {privateKey,publicKey}=await generateKeyPair("RS256");
  const appleJwk={...await exportJWK(publicKey),kid:"apple-fixture"};
  const appleID=async(subject:string)=>new SignJWT({}).setProtectedHeader({alg:"RS256",kid:"apple-fixture"})
    .setIssuer("https://appleid.apple.com").setAudience(fixtureConfig.clientId).setSubject(subject)
    .setIssuedAt().setExpirationTime("10m").sign(privateKey);
  const originalFetch=globalThis.fetch;
  let revokeFails=false, revokeCalls=0;
  globalThis.fetch=(async (request:string|URL|Request,init?:RequestInit)=>{
    const target=typeof request==="string"?request:request instanceof URL?request.href:request.url;
    if(target==="https://appleid.apple.com/auth/keys")return Response.json({keys:[appleJwk]});
    if(target==="https://appleid.apple.com/auth/token"){
      const candidate=(init?.body as URLSearchParams).get("refresh_token");
      return Response.json({id_token:await appleID(candidate==="wrong-user-token"?"foreign-subject":"fixture-apple-subject")});
    }
    if(target==="https://appleid.apple.com/auth/revoke"){
      revokeCalls++;
      expect((init?.body as URLSearchParams).get("token")).toBe("fixture-apple-refresh-token");
      return new Response(null,{status:revokeFails?503:200});
    }
    throw new Error("Unexpected external fixture request");
  }) as typeof fetch;
  const capture=async(id:string|undefined,refreshToken:string)=>app.fetch(new Request("http://deletion-fixture.invalid/api/app/apple-revocation-token",{method:"POST",headers:{"content-type":"application/json",...(id?{authorization:"Bearer "+id}:{})},body:JSON.stringify({refreshToken})}));
  try {
    expect((await capture(undefined,"fixture-apple-refresh-token")).status).toBe(401);
    expect((await capture(b,"fixture-apple-refresh-token")).status).toBe(403);
    expect((await capture(a,"wrong-user-token")).status).toBe(422);
    expect(await db.select().from(schema.appleAccountRevocationTokens)).toHaveLength(0);
    const saved=await capture(a,"fixture-apple-refresh-token");
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({stored:true});
    const [stored]=await db.select().from(schema.appleAccountRevocationTokens);
    expect(stored?.encryptedToken).not.toContain("fixture-apple-refresh-token");
    expect(openAppleRefreshToken(stored!.encryptedToken,a,"fixture-apple-subject",fixtureConfig)).toBe("fixture-apple-refresh-token");
  const rpc=(id?:string):AppRouterClient=>createORPCClient(new RPCLink({url:"http://deletion-fixture.invalid/api/rpc",headers:id?{authorization:"Bearer "+id}:{},fetch:async r=>app.fetch(r)}));
  const owner=rpc(a).accountDeletion, other=rpc(b).accountDeletion, ops=rpc(o).accountDeletion;
  await expect(rpc().accountDeletion.status()).rejects.toMatchObject({code:"UNAUTHORIZED"});
  await expect(owner.request({confirmation:"DELETE"})).rejects.toMatchObject({code:"SERVICE_UNAVAILABLE"});
  process.env.ACCOUNT_DELETION_ENABLED="1";
  await expect(other.queue()).rejects.toMatchObject({code:"FORBIDDEN"});
  await expect(owner.request({confirmation:"REMOVE"} as never)).rejects.toBeDefined();
  await expect(owner.request({confirmation:"DELETE",userId:b} as never)).rejects.toBeDefined();
  await expect(pg.exec("set role authenticated; select * from public.account_deletion_requests;")).rejects.toBeDefined();
  await pg.exec("reset role");
  const result=await owner.request({confirmation:"DELETE"});
  expect((await owner.request({confirmation:"DELETE"})).id).toBe(result.id);
  expect((await owner.status()).request?.id).toBe(result.id);
  expect(result.appleRevocationStatus).toBe("pending");
  await expect(owner.prepareAppleRevocation({id:result.id,dataReviewed:true})).rejects.toMatchObject({code:"FORBIDDEN"});
  expect(await ops.prepareAppleRevocation({id:result.id,dataReviewed:true})).toEqual({status:"revoked"});
  expect((await owner.status()).request?.appleRevocationStatus).toEqual("revoked");
  expect(revokeCalls).toBe(1);
  expect(await db.select().from(schema.appleAccountRevocationTokens)).toHaveLength(0);
  expect(await ops.prepareAppleRevocation({id:result.id,dataReviewed:true})).toEqual({status:"revoked"});
  expect(revokeCalls).toBe(1);
  // A later sign-in before processing completes restores a pending provider grant.
  expect((await capture(a,"fixture-apple-refresh-token")).status).toBe(200);
  expect((await owner.status()).request?.appleRevocationStatus).toBe("pending");
  revokeFails=true;
  expect(await ops.prepareAppleRevocation({id:result.id,dataReviewed:true})).toEqual({status:"manual_required"});
  expect((await owner.status()).request?.appleRevocationStatus).toEqual("manual_required");
  expect(revokeCalls).toBe(2);
  await expect(pg.exec("set role authenticated; select * from public.apple_account_revocation_tokens;")).rejects.toBeDefined();
  await pg.exec("reset role");
  expect((await other.status()).request).toBeNull();
  expect((await ops.queue()).rows.map(r=>r.userId)).toEqual([a]);
  expect(outgoing.map(x=>x.to)).toEqual(["operations@example.test"]);
  await expect(ops.confirmCompletion({id:result.id,dataReviewed:true})).rejects.toMatchObject({code:"CONFLICT"});
  const before=(await pg.query("select * from evidence order by id")).rows;
  expect(before).toHaveLength(2);
  // Simulates a scoped operator removal on a fictional auth row only.
  await pg.query("delete from auth.users where id=$1",[a]);
  expect(await db.select().from(schema.appleAccountRevocationTokens)).toHaveLength(0);
  await expect(owner.status()).rejects.toMatchObject({code:"UNAUTHORIZED"});
  failMail=true;
  await expect(ops.confirmCompletion({id:result.id,dataReviewed:true})).rejects.toBeDefined();
  expect((await ops.queue()).rows).toHaveLength(1);
  failMail=false;
  expect(await ops.confirmCompletion({id:result.id,dataReviewed:true})).toEqual({complete:true});
  expect(await ops.confirmCompletion({id:result.id,dataReviewed:true})).toEqual({complete:true});
  expect(outgoing.map(x=>x.to)).toEqual(["operations@example.test",a+"@example.test"]);
  expect(outgoing[1]?.text).toContain("https://support.apple.com/en-gb/102571");
  expect(outgoing[1]?.text).not.toContain("Your linked Apple access has been revoked.");
  expect((await ops.queue()).rows).toHaveLength(0);
  const [receipt]=await db.select().from(schema.accountDeletionRequests);
  expect(receipt.userId).toBeNull();
  expect(receipt.contactEmail).toBeNull();
  expect(receipt.completedAt).toBeTruthy();
  expect((await pg.query("select * from evidence order by id")).rows).toEqual(before);
  }finally{
    globalThis.fetch=originalFetch;
    delete process.env.APPLE_REVOCATION_CLIENT_ID;
    delete process.env.APPLE_REVOCATION_CLIENT_SECRET;
    delete process.env.APPLE_REVOCATION_ENCRYPTION_KEY;
  }
 }finally{await pg.close();}
},30_000);
