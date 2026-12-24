import assert from "node:assert/strict";
import {mock,test} from "bun:test";
import {createORPCClient} from "@orpc/client";
import {RPCLink} from "@orpc/client/fetch";
import {eq,getTableColumns,getTableName} from "drizzle-orm";
import {drizzle} from "drizzle-orm/pglite";
import {PGlite} from "@electric-sql/pglite";
import type {AppRouterClient} from "../src/api";
import * as schema from "../src/api/database/schema";

// Isolated in-memory database, never a live report.
const pg=new PGlite(),db=drizzle(pg,{schema});
mock.module("../src/api/database",()=>({db}));
const owner="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002";
mock.module("../src/api/lib/supabase-auth",()=>({verifyAccessToken:async(h:Headers)=>{
 const id=h.get("authorization")?.slice(7);return id&&[owner,other].includes(id)?{id,email:id+"@example.invalid"}:null;
}}));
const qi=(v:string)=>'"'+v.replaceAll('"','""')+'"';
test("actual completion and evidence-row RPCs validate confirmation, ownership, retry and signed records",async()=>{
 try{
  for(const table of [schema.profiles,schema.reports,schema.auditLog,schema.signatures,schema.tenantReports,schema.meterReadings,schema.keySets,schema.alarmChecks,schema.photos]){
   const cols=Object.values(getTableColumns(table)).map(c=>qi(c.name)+" "+c.getSQLType()+(c.primary?" PRIMARY KEY":"")+(typeof c.default==="number"||typeof c.default==="boolean"?" DEFAULT "+String(c.default):c.hasDefault&&c.getSQLType().startsWith("timestamp")?" DEFAULT now()":""));
   await pg.exec("CREATE TABLE "+qi(getTableName(table))+" ("+cols.join(",")+")");
  }
  for(const id of [owner,other])await db.insert(schema.profiles).values({id,name:"Fixture",email:id+"@example.invalid",role:"clerk",disabled:false});
  for(const [id,type] of [["report1","check_in"],["report2","check_out"],["report3","mid_term"],["report4","inventory_only"]] as const)await db.insert(schema.reports).values({id,userId:owner,propertyId:"fixture",type,status:"draft",pdfKey:"old.pdf"});
  const {default:app}=await import("../src/api");
  const connect=(id:string):AppRouterClient=>createORPCClient(new RPCLink({url:"http://fixture.invalid/api/rpc",headers:{authorization:"Bearer "+id},fetch:async(req)=>app.fetch(req)}));
  const staff=connect(owner),stranger=connect(other);
  await assert.rejects(()=>staff.reports.complete({id:"report1"}),/Confirm overall condition and cleanliness/);
  await assert.rejects(()=>staff.reports.complete({id:"report1",generalCondition:"good"}),/Confirm overall condition and cleanliness/);
  await assert.rejects(()=>stranger.reports.complete({id:"report1",generalCondition:"good",generalCleanliness:"clean"}));
  const row=await staff.reports.complete({id:"report1",generalCondition:"good",generalCleanliness:"generally_clean"});
  assert.equal(row.status,"completed");assert.equal(row.generalCondition,"good");assert.equal(row.generalCleanliness,"generally_clean");assert.equal(row.pdfKey,null);
  const repeat=await staff.reports.complete({id:"report1",generalCondition:"poor",generalCleanliness:"poor"});assert.equal(repeat.generalCondition,"good");
  for(const id of ["report2","report3","report4"]){const r=await staff.reports.complete({id,generalCondition:"fair",generalCleanliness:"na"});assert.equal(r.status,"completed");assert.equal(r.generalCondition,"fair");}
  const meter={id:"mtr_123456789",meterType:"Electricity",reading:"123"};
  assert.equal((await staff.reports.prepareEvidenceRow({kind:"meter",reportId:"report1",row:meter})).id,meter.id);
  await staff.reports.prepareEvidenceRow({kind:"meter",reportId:"report1",row:{...meter,reading:"stale"}});
  assert.equal((await db.select().from(schema.meterReadings).where(eq(schema.meterReadings.id,meter.id)))[0]?.reading,"123");
  await staff.reports.prepareEvidenceRow({kind:"meter",reportId:"report1",row:{...meter,id:"mtr_987654321"}});
  await staff.reports.prepareEvidenceRow({kind:"key",reportId:"report1",row:{id:"key_123456789",description:"Key set",quantity:1}});
  await staff.reports.prepareEvidenceRow({kind:"alarm",reportId:"report1",row:{id:"alm_123456789",alarmType:"Smoke alarm",status:"not_tested"}});
  assert.equal((await db.select().from(schema.meterReadings)).length,2);
  assert.equal((await db.select().from(schema.alarmChecks))[0]?.status,"not_tested");
  await assert.rejects(()=>staff.reports.prepareEvidenceRow({kind:"meter",reportId:"report2",row:meter}),/already in use/);
  await assert.rejects(()=>stranger.reports.prepareEvidenceRow({kind:"meter",reportId:"report1",row:{...meter,id:"mtr_111111111"}}));
  await db.insert(schema.signatures).values({id:"signature",reportId:"report1",signerRole:"clerk",signerName:"Fixture",storageKey:"signature"});
  await assert.rejects(()=>staff.reports.update({id:"report1",generalCondition:"poor"}),/signed or shared/);
  await assert.rejects(()=>staff.reports.prepareEvidenceRow({kind:"key",reportId:"report1",row:{id:"key_987654321",description:"New key",quantity:1}}),/unsigned revision/);
  assert.equal((await db.select().from(schema.keySets)).length,1);
 }finally{await pg.close();}
},30000);
