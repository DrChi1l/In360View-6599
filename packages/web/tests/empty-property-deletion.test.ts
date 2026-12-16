import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { mock, test } from "bun:test";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { eq, getTableColumns, getTableName } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import type { AppRouterClient } from "../src/api";
import * as schema from "../src/api/database/schema";

const pg = new PGlite();
const db = drizzle(pg, { schema });
const transaction = db.transaction.bind(db);
// postgres-js returns an array; PGlite wraps the equivalent rows in a result.
const execute = db.execute.bind(db);
Object.assign(db, { execute: async (q: Parameters<typeof db.execute>[0]) => (await execute(q)).rows });
Object.assign(db, { transaction:(callback: Parameters<typeof db.transaction>[0]) => transaction(tx => {
  const exec=tx.execute.bind(tx);
  Object.assign(tx,{execute:async(q: Parameters<typeof tx.execute>[0])=>(await exec(q)).rows});
  return callback(tx);
}) });
mock.module("../src/api/database",()=>({db}));
const owner="00000000-0000-4000-8000-000000000001";
const other="00000000-0000-4000-8000-000000000002";
mock.module("../src/api/lib/supabase-auth",()=>({
 verifyAccessToken:async(h:Headers)=>{
  const id=h.get("authorization")?.slice(7);
  return id&&[owner,other].includes(id)?{id,email:id+"@example.invalid"}:null;
 },
}));
const qi=(v:string)=>'"'+v.replaceAll('"','""')+'"';

test("permanent property delete is owner-only, fail-closed, and never cascades related records",async()=>{
 try{
  for(const table of [schema.profiles,schema.auditLog,schema.properties,schema.reports,schema.rooms,schema.photos,schema.scheduledInspections,schema.propertyTenancies]){
   const cols=Object.values(getTableColumns(table)).map(c=>qi(c.name)+" "+c.getSQLType()
    +(c.primary?" PRIMARY KEY":"")+(typeof c.default==="boolean"?" DEFAULT "+String(c.default):""));
   await pg.exec("CREATE TABLE "+qi(getTableName(table))+" ("+cols.join(", ")+")");
  }
  await pg.exec("ALTER TABLE property_tenancies ADD FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE; CREATE TABLE compliance_documents (id text PRIMARY KEY, property_id text REFERENCES properties(id) ON DELETE CASCADE)");
  for(const id of [owner,other])await db.insert(schema.profiles).values({id,name:"Fixture",email:id+"@example.invalid",role:"clerk",disabled:false});
  const empty="prp_123456789",withReport="prp_223456789",withTenancy="prp_323456789",withDocument="prp_423456789",withPhoto="prp_523456789",shared="prp_623456789",legacy="00000000-0000-4000-8000-000000000003",scheduled="prp_723456789",withCover="prp_823456789";
  for(const id of [empty,withReport,withTenancy,withDocument,withPhoto,shared,legacy,scheduled,withCover]){
   await db.insert(schema.properties).values({id,userId:owner,addressLine1:"Fictional Road",postcode:"AB1 2CD",
    ...(id===shared?{agencyUserId:other}:id===withCover?{frontPhotoKey:"fixture/cover.jpg"}:{})});
  }
  // No actual storage reads occur in deleteEmpty or the eligibility helper.
  await pg.exec(`INSERT INTO reports (id,property_id,user_id,type,status) VALUES ('signed','${withReport}','${other}','check_in','signed');
   INSERT INTO property_tenancies(id,property_id) VALUES ('tenant','${withTenancy}');
   INSERT INTO compliance_documents(id,property_id) VALUES ('compliance','${withDocument}');
   INSERT INTO photos(id,property_id) VALUES ('photo','${withPhoto}');
   INSERT INTO scheduled_inspections(id,property_id) VALUES ('schedule','${scheduled}');`);
  const {default:app}=await import("../src/api");
  const connect=(id:string):AppRouterClient=>createORPCClient(new RPCLink({
   url:"http://property-fixture.invalid/api/rpc",headers:{authorization:"Bearer "+id},
   fetch:async(req)=>app.fetch(req),
  }));
  const staff=connect(owner),stranger=connect(other);
  await assert.rejects(()=>staff.properties.deleteEmpty({id:empty}),/cannot be deleted safely/i);
  const migration=await readFile(new URL("../drizzle/0027_protect_property_references.sql",import.meta.url),"utf8");
  await pg.exec("BEGIN;"+migration+"COMMIT;");
  assert.equal((await staff.properties.get({id:empty,mobileWorkspace:true})).canDeleteEmpty,true);
  await assert.rejects(()=>stranger.properties.deleteEmpty({id:empty}),/not found/i);
  for(const id of [withReport,withTenancy,withDocument,withPhoto,shared,legacy,scheduled,withCover]){
   await assert.rejects(()=>staff.properties.deleteEmpty({id}),/cannot be deleted safely/i);
   assert.equal((await db.select({id:schema.properties.id}).from(schema.properties).where(eq(schema.properties.id,id))).length,1);
  }
  await staff.properties.setArchived({id:withReport,archived:true});
  assert.deepEqual((await staff.properties.list({archivedOnly:true})).map(p=>[p.id,p.reportCount]),[[withReport,1]]);
  await staff.properties.setArchived({id:withReport,archived:false});
  assert.equal((await staff.properties.deleteEmpty({id:empty})).ok,true);
  assert.equal((await db.select().from(schema.properties).where(eq(schema.properties.id,empty))).length,0);
  for(const table of ["reports","photos","scheduled_inspections","property_tenancies","compliance_documents"]){
   await assert.rejects(pg.exec(`INSERT INTO ${table}(id,property_id) VALUES ('race','${empty}')`),/foreign key constraint/i);
  }
 }finally{await pg.close();}
},30_000);
