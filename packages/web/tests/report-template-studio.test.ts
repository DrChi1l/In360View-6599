import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { mock,test } from "bun:test";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { eq,getTableColumns,getTableName } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import { PDFDocument } from "pdf-lib";
import { defaultReportTemplateConfig as config, reportTemplatePresets } from "../src/shared/report-template";
import { parseReportTemplateReference } from "../src/api/lib/report-template-files";
import type { AppRouterClient } from "../src/api";
import * as schema from "../src/api/database/schema";
import { s3 } from "../src/api/lib/s3";

const pg=new PGlite();
const db=drizzle(pg,{schema});
mock.module("../src/api/database",()=>({db}));
const owner="00000000-0000-4000-8000-000000000001", other="00000000-0000-4000-8000-000000000002", agency="00000000-0000-4000-8000-000000000003";
mock.module("../src/api/lib/supabase-auth",()=>({
  verifyAccessToken:async(h:Headers)=>{
    const id=h.get("authorization")?.slice(7);
    return id&&[owner,other,agency].includes(id)?{id,email:id+"@example.invalid"}:null;
  },
}));
const store=new Map<string,Uint8Array>();
const originalSend=s3.send;
const realS3=process.env.REPORT_TEMPLATE_TEST_S3==="1";
if(!realS3)Object.assign(s3,{send:async(command:{constructor:{name:string};input:{Bucket:string;Key:string;Body?:Uint8Array}})=>{
  assert.equal(command.input.Bucket,"private-template-reference-fixture");
  if(command.constructor.name==="PutObjectCommand")store.set(command.input.Key,command.input.Body!);
  else if(command.constructor.name==="DeleteObjectCommand")store.delete(command.input.Key);
  else throw new Error("Unexpected storage command");
}});
const qi=(v:string)=>'"'+v.replaceAll('"','""')+'"';
const templateName="Fictional sample style";

test("template settings, references and report snapshots stay owner scoped through actual RPC",async()=>{
 try{
  for(const table of [schema.profiles,schema.auditLog,schema.reports,schema.signatures,schema.tenantReports]){
    const cols=Object.values(getTableColumns(table)).map(c=>qi(c.name)+" "+c.getSQLType()+(c.primary?" PRIMARY KEY":""));
    await pg.exec("CREATE TABLE "+qi(getTableName(table))+" ("+cols.join(", ")+")");
  }
  await pg.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
  await pg.exec(await readFile(new URL("../drizzle/0030_report_template_studio.sql",import.meta.url),"utf8"));
  await pg.exec("SET ROLE authenticated;");
  await assert.rejects(pg.query("SELECT * FROM report_templates"),/permission denied/);
  await pg.exec("RESET ROLE;");
  for(const id of [owner,other,agency])await db.insert(schema.profiles).values({id,name:"Fictional owner",email:id+"@example.invalid",role:id===agency?"agency":"clerk",disabled:false,createdAt:new Date(),updatedAt:new Date()});
  const draft="draft_report", signed="signed_report", completed="completed_report", shared="shared_report", captured="captured_report";
  for(const [id,status] of [[draft,"draft"],[signed,"signed"],[completed,"completed"],[shared,"draft"],[captured,"draft"]])await db.insert(schema.reports).values({
    id,propertyId:"fictional_property",userId:owner,type:"check_in",status,lockedAt:status==="signed"?new Date():null,pdfKey:"old-proof.pdf",
  });
  await db.insert(schema.tenantReports).values({id:"fictional-share",tokenHash:"example-token-hash",sourceReportId:shared,snapshot:"{}",snapshotHash:"test",response:"{}"});
  await db.insert(schema.signatures).values({id:"fictional-sig",reportId:captured,signerRole:"clerk",signerName:"Fictional",storageKey:"fictional-signature.png"});
  const {createApp}=await import("../src/api/__core/app");
  const {reportTemplates}=await import("../src/api/routes/report-templates");
  const app=createApp({reportTemplates});
  const connect=(id?:string):AppRouterClient=>createORPCClient(new RPCLink({url:"http://template-fake.invalid/api/rpc",
    headers:id?{authorization:"Bearer "+id}:{},fetch:async req=>app.fetch(req)}));
  const staff=connect(owner).reportTemplates,stranger=connect(other).reportTemplates;
  process.env.REPORT_TEMPLATE_STUDIO="0";
  process.env.REPORT_TEMPLATE_STORAGE_READY="1";
  await assert.rejects(()=>staff.list({}),/not enabled/i);
  process.env.REPORT_TEMPLATE_STUDIO="1";
  process.env.REPORT_TEMPLATE_REFERENCE_BUCKET="private-template-reference-fixture";
  await assert.rejects(()=>connect().reportTemplates.list({}),/unauthorized/i);
  await assert.rejects(()=>connect(agency).reportTemplates.list({}),/available to clerks/i);
  const first=await staff.save({name:templateName,reportType:"check_in",config});
  assert.equal(first.version,1);
  assert.deepEqual(await stranger.list({}),[]);
  await assert.rejects(()=>stranger.apply({reportId:draft,templateId:first.id}),/not found/i);
  await assert.rejects(()=>stranger.save({id:first.id,expectedVersion:1,name:"Not allowed",reportType:"check_in",config}),/unavailable/i);
  await assert.rejects(()=>stranger.openReference({id:first.id}),/not found/i);
  const wrong=await staff.save({name:"Mid-Term sample",reportType:"mid_term",config});
  await assert.rejects(()=>staff.apply({reportId:draft,templateId:wrong.id}),/report type/i);
  for(const reportId of [signed,completed,shared,captured]) await assert.rejects(()=>staff.apply({reportId,templateId:first.id}),/before completing/i);
  await staff.apply({reportId:draft,templateId:first.id});
  const [row]=await db.select().from(schema.reports).where(eq(schema.reports.id,draft));
  assert.equal(row.pdfKey,null);
  assert.deepEqual(await staff.applied({reportId:draft}),{name:templateName,version:1});
  const next=await staff.save({id:first.id,expectedVersion:1,name:"New name",reportType:"check_in",config:{...config,preset:"ledger"}});
  assert.equal(next.version,2);
  await assert.rejects(()=>staff.save({id:first.id,expectedVersion:1,name:"Stale",reportType:"check_in",config}),/changed/i);
  const {appliedReportTemplate}=await import("../src/api/lib/report-template-studio");
  assert.deepEqual(await appliedReportTemplate(draft),config);
  const doc=await PDFDocument.create();doc.addPage();
  const base64=Buffer.from(await doc.save()).toString("base64");
  await assert.rejects(()=>stranger.upload({id:first.id,filename:"Blank.pdf",base64}),/not found/i);
  await assert.rejects(()=>staff.upload({id:first.id,filename:"Blank.pdf",base64:Buffer.from("not a PDF").toString("base64")}),/valid PDF/i);
  await staff.upload({id:first.id,filename:"Blank.pdf",base64});
  await staff.upload({id:first.id,filename:"Blank.docx",base64:"UEsDBBQAAAAIAJWFkF2sbhJangAAANwAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbF2PsQ7CMBBDf6XKitqrGBhQ24UdGPiBU3JtI5pLlBwF/p4EpA6Mlu1nubu9A6Xq5RZOvZpFwhEg6ZkcpsYH4uyMPjqULOMEAfUdJ4J92x5AexZiqaUw1NBdVorRGqquGOWMjnoFTx8NGK8fLiebTFPV6Vcry73CEBarUaxnWNn8bdZ+HK2mrV9oIXpNKVme3NJsjkPLu4KHoYPvqeEDUEsDBBQAAAAIAJWFkF1M12HDXAAAAGkAAAARAAAAd29yZC9kb2N1bWVudC54bWxFzEEKgCAQQNGrRAdookULMe9iaiU4M+IY1u1z1/Lz4OumPLsbA9XhwUSi2jZetWYFIO4KaGXiHKjbwQVt7VlOaFx8LuyCSKQTEyzzvALaSKPRTe3sXzAa/rn5AFBLAQIUAxQAAAAIAJWFkF2sbhJangAAANwAAAATAAAAAAAAAAAAAACAAQAAAABbQ29udGVudF9UeXBlc10ueG1sUEsBAhQDFAAAAAgAlYWQXUzXYcNcAAAAaQAAABEAAAAAAAAAAAAAAIABzwAAAHdvcmQvZG9jdW1lbnQueG1sUEsFBgAAAAACAAIAgAAAAFoBAAAAAA=="});
  await assert.rejects(()=>staff.upload({id:first.id,filename:"With macro.docx",base64:"UEsDBBQAAAAIAJWFkF2sbhJangAAANwAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbF2PsQ7CMBBDf6XKitqrGBhQ24UdGPiBU3JtI5pLlBwF/p4EpA6Mlu1nubu9A6Xq5RZOvZpFwhEg6ZkcpsYH4uyMPjqULOMEAfUdJ4J92x5AexZiqaUw1NBdVorRGqquGOWMjnoFTx8NGK8fLiebTFPV6Vcry73CEBarUaxnWNn8bdZ+HK2mrV9oIXpNKVme3NJsjkPLu4KHoYPvqeEDUEsDBBQAAAAIAJWFkF1M12HDXAAAAGkAAAARAAAAd29yZC9kb2N1bWVudC54bWxFzEEKgCAQQNGrRAdookULMe9iaiU4M+IY1u1z1/Lz4OumPLsbA9XhwUSi2jZetWYFIO4KaGXiHKjbwQVt7VlOaFx8LuyCSKQTEyzzvALaSKPRTe3sXzAa/rn5AFBLAwQUAAAACACVhZBd4iU3sCEAAAAfAAAAEwAAAHdvcmQvdmJhUHJvamVjdC5iaW5Ly0wuyczPS8xRKEotTi0qS01RSM0rKapUyE0syk4tAgBQSwECFAMUAAAACACVhZBdrG4SWp4AAADcAAAAEwAAAAAAAAAAAAAAgAEAAAAAW0NvbnRlbnRfVHlwZXNdLnhtbFBLAQIUAxQAAAAIAJWFkF1M12HDXAAAAGkAAAARAAAAAAAAAAAAAACAAc8AAAB3b3JkL2RvY3VtZW50LnhtbFBLAQIUAxQAAAAIAJWFkF3iJTewIQAAAB8AAAATAAAAAAAAAAAAAACAAVoBAAB3b3JkL3ZiYVByb2plY3QuYmluUEsFBgAAAAADAAMAwQAAAKwBAAAAAA=="}),/macro-enabled/i);
  await staff.upload({id:first.id,filename:"Replacement.pdf",base64});
  let checkedUrl:string|undefined;
  if(!realS3)assert.equal(store.size,1);
  if(realS3){
    const {url}=await staff.openReference({id:first.id});
    checkedUrl=url;
    const signedUrl=new URL(url);assert.equal(signedUrl.searchParams.get("X-Amz-Expires"),"60");
    const response=await fetch(url);assert.equal(response.status,200);assert.equal(Buffer.from(await response.arrayBuffer()).toString("base64"),base64);
  }
  const list=await staff.list({reportType:"check_in"});
  assert.equal(list[0].referenceName,"Replacement.pdf");
  assert(!("referenceKey" in list[0]));
  await staff.archive({id:first.id});
  if(checkedUrl)assert.equal((await fetch(checkedUrl)).status,404);
  if(!realS3)assert.equal(store.size,0);assert.equal((await staff.list({reportType:"check_in"})).length,0);
  assert.deepEqual(await appliedReportTemplate(draft),config);
  await staff.apply({reportId:draft,templateId:null});
  assert.equal(await appliedReportTemplate(draft),undefined);
  for(const preset of reportTemplatePresets){
    const output=await staff.preview({name:"Fictional",reportType:"check_in",config:{...config,preset}});
    const parsed=await PDFDocument.load(Buffer.from(output.base64,"base64"));
    assert(parsed.getPageCount()>=3);
  }
  assert.throws(()=>parseReportTemplateReference("Blank.docx",Buffer.from("Not a Word archive").toString("base64")),/valid PDF or DOCX/);
 }finally{Object.assign(s3,{send:originalSend});delete process.env.REPORT_TEMPLATE_STUDIO;delete process.env.REPORT_TEMPLATE_STORAGE_READY;await pg.close();}
},45000);
