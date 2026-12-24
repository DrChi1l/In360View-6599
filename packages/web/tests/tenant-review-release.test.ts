import assert from "node:assert/strict";
import { mock, test } from "bun:test";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { eq, getTableColumns, getTableName } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import type { AppRouterClient } from "../src/api";
import * as schema from "../src/api/database/schema";

// Never run this fixture against application configuration or remote data.
const pg = new PGlite();
const db = drizzle(pg, { schema });
const transaction = db.transaction.bind(db);
Object.assign(db, { transaction: (callback: Parameters<typeof db.transaction>[0]) => transaction(tx => {
  // postgres-js returns an array; PGlite wraps the equivalent rows in a result.
  const execute = tx.execute.bind(tx);
  Object.assign(tx, { execute: async (query: Parameters<typeof tx.execute>[0]) => (await execute(query)).rows });
  return callback(tx);
}) });
const q = (value: string) => '"' + value.replaceAll('"', '""') + '"';
const ownerId="00000000-0000-4000-8000-000000000001";
mock.module("../src/api/lib/supabase-auth",()=>({
  verifyAccessToken:async (h:Headers)=>h.get("authorization")==="Bearer fixture-local-owner"
    ? {id:ownerId,email:"inspector@example.invalid",role:"clerk"}:null,
}));
const assets =new Map<string, Uint8Array>();
let shouldFailSignatureOnce = true;
mock.module("../src/api/database", () => ({ db }));
mock.module("../src/api/lib/s3", () => ({
  s3: { send: async () => { throw new Error("Unexpected storage request"); } },
  presignGet: async () => "https://tenant-fixture.invalid/photo",
  presignPut: async () => { throw new Error("Unexpected direct upload"); },
  presignSizedPut: async () => { throw new Error("Unexpected booking PDF upload"); },
  getBoundedObject: async () => { throw new Error("Unexpected booking PDF read"); },
  deletePrivateObject: async () => { throw new Error("Unexpected booking PDF deletion"); },
  putObject: async (key: string, bytes: Uint8Array) => {
    if (shouldFailSignatureOnce && key.endsWith(".png")) {
      shouldFailSignatureOnce = false;
      throw new Error("Simulated temporary storage failure");
    }
    assets.set(key, bytes);
  },
  getObjectBytes: async (key: string) => assets.get(key) ?? null,
  headObjectSize: async (key: string) => assets.get(key)?.length ?? null,
  deleteObject: async (key: string) => void assets.delete(key),
  assertStoredReportPhoto: async () => { throw new Error("Unexpected storage request"); },
  getReportPhotoDigest: async () => { throw new Error("Unexpected inspection photo digest request"); },
}));

test("Tenant photo and signature persist across draft reload and immutable signed submission", async () => {
  const messages: {to:string[];subject:string;text:string}[]=[];
  const oldFetch=globalThis.fetch;
  const oldKey=process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY="fixture-key";
  globalThis.fetch=Object.assign(async (input:RequestInfo | URL,init?:RequestInit) => {
    assert.equal(String(input),"https://api.resend.com/emails");
    messages.push(JSON.parse(String(init?.body)));
    return Response.json({id:"fixture-only"});
  },{preconnect:oldFetch.preconnect});
  try {
    for (const table of [schema.tenantReports,schema.tenantAssets,schema.tenantRateLimits,schema.reports,schema.signatures,schema.profiles,schema.auditLog,schema.properties,schema.rooms,schema.items,schema.meterReadings,schema.keySets,schema.alarmChecks,schema.photos]) {
      const cols = Object.values(getTableColumns(table)).map(c => q(c.name) + " " + c.getSQLType() + (c.primary ? " PRIMARY KEY" : "") + (typeof c.default === "number" || typeof c.default === "boolean" ? " DEFAULT " + String(c.default) : c.hasDefault && c.getSQLType().startsWith("timestamp") ? " DEFAULT now()" : ""));
      await pg.exec("CREATE TABLE IF NOT EXISTS " + q(getTableName(table)) + " (" + cols.join(",") + ")");
    }
    const { default: app } = await import("../src/api");
    const client: AppRouterClient = createORPCClient(new RPCLink({
      url: "http://tenant-fixture.invalid/api/rpc",
      fetch: async (request) => app.fetch(request),
    }));
    const link = await app.request("http://tenant-fixture.invalid/api/tenant-report", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ schemaVersion:1, report:{reference:"CI-FICTIONAL",type:"check_in",inspectionDate:"2026-09-12",inspectorName:"Test Clerk",property:{address:"1 Fictional Road",postcode:"AB1 2CD"},summary:"Fictional fixture",rooms:[{id:"kitchen",name:"Kitchen",items:[],photoUrls:[]}]}}),
    });
    assert.equal(link.status, 201);
    const publicLink = await link.json() as { token: string };
    const fixture = await client.tenantReport.get({token:publicLink.token});
    const store = await import("../src/api/lib/tenant-store");
    await db.insert(schema.profiles).values({id:ownerId,email:"inspector@example.invalid",role:"clerk"});
    await db.insert(schema.reports).values({id:"fixture",propertyId:"fixture",userId:ownerId,type:"check_in",status:"completed",tenantPresent:true});
    const publish = () => store.issueTenantLink({schemaVersion:1,report:fixture.report},"fixture");
    await assert.rejects(publish,/tenant was present/i);
    await db.update(schema.reports).set({tenantPresent:false}).where(eq(schema.reports.id,"fixture"));
    await db.insert(schema.signatures).values({id:"local",reportId:"fixture",signerRole:"tenant",signerName:"Fictional Tenant",storageKey:"fixture"});
    await assert.rejects(publish,/already signed in person/i);
    await db.delete(schema.signatures).where(eq(schema.signatures.id,"local"));
    await db.update(schema.reports).set({lockedAt:new Date()}).where(eq(schema.reports.id,"fixture"));
    await assert.rejects(publish,/unlocked/i);
    await db.update(schema.reports).set({lockedAt:null}).where(eq(schema.reports.id,"fixture"));
    const {token:stale} = await publish();
    const {token} = await publish();
    await store.recordTenantInvitationAccepted("fixture",stale,"wrong@example.invalid");
    assert.equal((await store.getTenantStatusForReport("fixture") as {sentAt?:string|null}).sentAt,null);
    await store.recordTenantInvitationAccepted("fixture",token,"tenant@example.invalid");
    const sent = await store.getTenantStatusForReport("fixture") as {sentAt?:string|null;sentTo?:string|null;invitationAcceptedAt?:string|null};
    assert.equal(sent.sentTo,"tenant@example.invalid");
    assert(sent.sentAt);
    assert.equal(sent.invitationAcceptedAt,sent.sentAt);
    assert.equal(await store.tenantInvitationAcceptedAt({id:"legacy",sentAt:new Date()}),null);
    const initial = await client.tenantReport.get({ token });
    const picture = await sharp({create:{width:120,height:70,channels:3,background:"#537572"}}).jpeg().toBuffer();
    const photo = await client.tenantReport.savePhoto({ token, image:picture.toString("base64") });
    const ink = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" fill="white"/><path d="M15 80L100 20l22 50 65 -30 61 20" stroke="#12065C" stroke-width="6" fill="none"/></svg>')).png().toBuffer();
    const sign = () => client.tenantReport.saveSignature({ token, png:ink.toString("base64") });
    await assert.rejects(sign,/could not be saved/i);
    assert.equal(assets.size, 1, "A failed signature upload must leave no stored or linked signature.");
    const signature = await sign();
    const response = { name:"Fictional Tenant", approval:"with_observations" as const, comments:[{itemId:null,roomId:"kitchen",text:"Sample observation"}], photos:[{itemId:null,roomId:"kitchen",assetId:photo.assetId,caption:"Fixture photo"}], signatureAssetId:signature.assetId };
    const saved = await client.tenantReport.save({ token, revision:initial.revision, response });
    await assert.rejects(()=>store.issueTenantLink({schemaVersion:1,report:fixture.report},"fixture","other@example.invalid"),/same email/i);
    const draft = await client.tenantReport.get({ token });
    assert.equal(draft.status, "open");
    assert.equal(draft.tenant.photos[0]?.assetId, photo.assetId);
    assert.equal(draft.tenant.signature?.assetId, signature.assetId);
    assert.equal(draft.tenant.comments[0]?.text, response.comments[0].text);
    assert.equal(draft.tenant.photos[0]?.roomId, "kitchen");
    assert.equal(assets.size, 2);
    await assert.rejects(
      () => client.tenantReport.submit({ token, revision:saved.revision, response:{...response,signatureAssetId:null}, accepted:true }),
      /draw your signature/i,
    );
    assert.equal(messages.length,0);
    await client.tenantReport.submit({ token, revision:saved.revision, response, accepted:true });
    assert.deepEqual(messages.map(m=>m.to),[["inspector@example.invalid"]]);
    assert.equal(messages[0].subject,"Tenant signature received");
    assert(!messages[0].text.includes(token) && !messages[0].text.includes("Fictional"));
    await assert.rejects(()=>client.tenantReport.submit({ token, revision:saved.revision, response, accepted:true }),/locked/i);
    await assert.rejects(publish,/already signed/i);
    assert.equal(messages.length,1);
    const final = await client.tenantReport.get({ token });
    assert.equal(final.status, "submitted");
    assert.equal(final.tenant.photos[0]?.assetId, photo.assetId);
    assert.equal(final.tenant.signature?.assetId, signature.assetId);
    await assert.rejects(() => client.tenantReport.save({ token, revision:final.revision, response }), (error: any) => error.code === "CONFLICT");

    const staff:AppRouterClient=createORPCClient(new RPCLink({
      url:"http://tenant-fixture.invalid/api/rpc",headers:()=>({authorization:"Bearer fixture-local-owner"}),
      fetch:async request=>app.fetch(request),
    }));
    await db.insert(schema.properties).values({id:"fixture",userId:ownerId,addressLine1:"1 Fictional Road",postcode:""});
    for(const [id,tenantPresent] of [["in-person",true],["absent",false]] as const){
      await db.insert(schema.reports).values({id,propertyId:"fixture",userId:ownerId,type:"check_in",status:"completed",tenantPresent});
    }
    const capture=(reportId:string,signerRole:"clerk"|"tenant",signerName:string)=>staff.signatures.create({
      reportId,signerRole,signerName,imageBase64:ink.toString("base64"),
    });
    const clerk=await capture("in-person","clerk","Original clerk");
    await assert.rejects(()=>capture("in-person","clerk","Replacement"),/already on file/i);
    await assert.rejects(()=>staff.signatures.remove({id:clerk.id}),/redraft/i);
    await assert.rejects(()=>staff.reports.reopen({id:"in-person"}),/re-draft/i);
    await assert.rejects(()=>staff.reports.remove({id:"in-person"}),/cannot be deleted/i);
    await assert.rejects(()=>capture("absent","tenant","Absent tenant"),/private email link/i);
    await capture("in-person","tenant","Attending tenant");
    await assert.rejects(()=>capture("in-person","tenant","Duplicate tenant"),/already on file/i);
    const onFile=await staff.signatures.list({reportId:"in-person"});
    assert.deepEqual(onFile.map(s=>s.signerName).sort(),["Attending tenant","Original clerk"]);
    assert.equal(onFile.find(s=>s.signerRole==="clerk")?.id,clerk.id);
    const revised=await staff.reports.redraft({id:"in-person"});
    assert.notEqual(revised.id,"in-person");
    assert.equal((await staff.signatures.list({reportId:revised.id})).length,0);
    await staff.reports.complete({id:revised.id,generalCondition:"good",generalCleanliness:"clean"});
    await capture(revised.id,"clerk","New revision clerk");
    assert.equal((await staff.signatures.list({reportId:"in-person"})).length,2);
    await assert.rejects(()=>staff.tenantReport.redraft({reportId:"fixture",shareId:"fixture"}),/Re-draft report/i);
  } finally {
    globalThis.fetch=oldFetch;
    if(oldKey===undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY=oldKey;
    await pg.close();
  }
}, 30_000);
