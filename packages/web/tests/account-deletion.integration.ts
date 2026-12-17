import { expect, mock, test } from "bun:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { AppRouterClient } from "../src/api";
import * as schema from "../src/api/database/schema";

const a="00000000-0000-4000-8000-000000000001", b="00000000-0000-4000-8000-000000000002", o="00000000-0000-4000-8000-000000000003";
const pg=new PGlite(), db=drizzle(pg,{schema});
const outgoing:{to:string;subject:string}[]=[];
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
 notify:async (message:{to:string;subject:string})=>{outgoing.push(message);return {sent:true};},
 sendEmail:async (message:{to:string;subject:string})=>{if(failMail)throw new Error("Fixture mail failure");outgoing.push(message);return {id:"fixture-receipt"};},
}));
test("requests are private, idempotent and non-destructive; operator completion requires actual login removal and an accepted email",async()=>{
 try{
  process.env.ADMIN_EMAILS=o+"@example.test";
  process.env.ACCOUNT_DELETION_ENABLED="0";
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users(id uuid primary key);
    create table profiles(id uuid primary key references auth.users on delete cascade,email text,name text,report_logo text,company_name text,phone text,role text,disabled bool,created_at timestamp,updated_at timestamp);
    create table evidence(id text primary key, owner uuid not null);
    insert into auth.users values ('${a}'),('${b}'),('${o}');
    insert into profiles (id,email,name,role,disabled) values ('${a}','${a}@example.test','Owner','clerk',false),('${b}','${b}@example.test','Ordinary admin','admin',false),('${o}','${o}@example.test','Operator','admin',false);
    insert into evidence values ('signed report fixture','${a}'),('other workspace fixture','${b}');
  `);
  await pg.exec(await Bun.file(new URL("../drizzle/0031_account_deletion_requests.sql",import.meta.url)).text());
  const {createApp}=await import("../src/api/__core/app");
  const {accountDeletion}=await import("../src/api/routes/account-deletion");
  const app=createApp({accountDeletion});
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
  expect((await other.status()).request).toBeNull();
  expect((await ops.queue()).rows.map(r=>r.userId)).toEqual([a]);
  expect(outgoing.map(x=>x.to)).toEqual(["operations@example.test"]);
  await expect(ops.confirmCompletion({id:result.id,dataReviewed:true})).rejects.toMatchObject({code:"CONFLICT"});
  const before=(await pg.query("select * from evidence order by id")).rows;
  expect(before).toHaveLength(2);
  // Simulates a scoped operator removal on a fictional auth row only.
  await pg.query("delete from auth.users where id=$1",[a]);
  await expect(owner.status()).rejects.toMatchObject({code:"UNAUTHORIZED"});
  failMail=true;
  await expect(ops.confirmCompletion({id:result.id,dataReviewed:true})).rejects.toBeDefined();
  expect((await ops.queue()).rows).toHaveLength(1);
  failMail=false;
  expect(await ops.confirmCompletion({id:result.id,dataReviewed:true})).toEqual({complete:true});
  expect(await ops.confirmCompletion({id:result.id,dataReviewed:true})).toEqual({complete:true});
  expect(outgoing.map(x=>x.to)).toEqual(["operations@example.test",a+"@example.test"]);
  expect((await ops.queue()).rows).toHaveLength(0);
  const [receipt]=await db.select().from(schema.accountDeletionRequests);
  expect(receipt.userId).toBeNull();
  expect(receipt.contactEmail).toBeNull();
  expect(receipt.completedAt).toBeTruthy();
  expect((await pg.query("select * from evidence order by id")).rows).toEqual(before);
 }finally{await pg.close();}
},30_000);
