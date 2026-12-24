import assert from "node:assert/strict";
import { tenantInvitation } from "../src/api/lib/tenant-invitation";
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
const signedReads:{key:string;ttl:number;attachment:boolean}[]=[];
let shouldFailSignatureOnce = true;
mock.module("../src/api/database", () => ({ db }));
mock.module("../src/api/lib/s3", () => ({
  s3: { send: async () => { throw new Error("Unexpected storage request"); } },
  presignGet: async (key:string,ttl:number,attachment=false) => {signedReads.push({key,ttl,attachment});return "https://tenant-fixture.invalid/photo";},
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
  const oldTemplateReady=process.env.REPORT_TEMPLATE_STORAGE_READY;
  process.env.REPORT_TEMPLATE_STORAGE_READY="1";
  process.env.RESEND_API_KEY="fixture-key";
  globalThis.fetch=Object.assign(async (input:RequestInfo | URL,init?:RequestInit) => {
    assert.equal(String(input),"https://api.resend.com/emails");
    messages.push(JSON.parse(String(init?.body)));
    return Response.json({id:"fixture-only"});
  },{preconnect:oldFetch.preconnect});
  try {
    for (const table of [schema.tenantReports,schema.tenantAssets,schema.tenantRateLimits,schema.reports,schema.reportTemplateSnapshots,schema.propertyTenancies,schema.signatures,schema.profiles,schema.auditLog,schema.properties,schema.rooms,schema.items,schema.meterReadings,schema.keySets,schema.alarmChecks,schema.photos]) {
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
    const {token:stale,dueAt:deadline} = await publish();
    const initialRead=await client.tenantReport.get({token:stale});
    assert.equal(initialRead.receiptConfirmedAt,null);
    assert.equal(initialRead.finalisedAt,null);
    const oldReceipt=await client.tenantReport.acknowledgeReceipt({token:stale,acknowledged:true});
    assert.equal((await client.tenantReport.get({token:stale})).receiptConfirmedAt,oldReceipt.receivedAt);
    const {token,dueAt:renewedDeadline} = await publish();
    assert.equal(renewedDeadline,deadline,"Resending must not extend the review deadline.");
    await assert.rejects(()=>client.tenantReport.acknowledgeReceipt({token:stale,acknowledged:true}));
    await assert.rejects(()=>client.tenantReport.downloadFinal({token:stale}));
    assert.equal((await client.tenantReport.get({token})).receiptConfirmedAt,null,"The new invitation has its own receipt.");
    await store.recordTenantInvitationAccepted("fixture",stale,"wrong@example.invalid");
    assert.equal((await store.getTenantStatusForReport("fixture") as {sentAt?:string|null}).sentAt,null);
    await store.recordTenantInvitationAccepted("fixture",token,"tenant@example.invalid");
    const sent = await store.getTenantStatusForReport("fixture") as {sentAt?:string|null;sentTo?:string|null;invitationAcceptedAt?:string|null};
    assert.equal(sent.sentTo,"tenant@example.invalid");
    assert(sent.sentAt);
    assert.equal(sent.invitationAcceptedAt,sent.sentAt);
    assert.equal(await store.tenantInvitationAcceptedAt({id:"legacy",sentAt:new Date()}),null);
    const initial = await client.tenantReport.get({ token });
    assert.equal(initial.receiptConfirmedAt,null,"Email provider acceptance is not tenant receipt.");
    const acknowledged=await client.tenantReport.acknowledgeReceipt({token,acknowledged:true});
    assert.equal((await client.tenantReport.acknowledgeReceipt({token,acknowledged:true})).receivedAt,acknowledged.receivedAt);
    assert.equal((await store.getTenantStatusForReport("fixture") as {receiptConfirmedAt?:string|null}).receiptConfirmedAt,acknowledged.receivedAt);
    const readAgain=await client.tenantReport.get({token});
    assert.equal(readAgain.receiptConfirmedAt,acknowledged.receivedAt);
    assert.equal(readAgain.revision,initial.revision);
    assert.equal(readAgain.tenant.submittedAt,null);
    await assert.rejects(()=>client.tenantReport.downloadFinal({token}));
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
    assert.equal(draft.receiptConfirmedAt,acknowledged.receivedAt);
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
    assert.equal(final.receiptConfirmedAt,acknowledged.receivedAt);
    assert.equal(final.finalisedAt,null);
    await assert.rejects(()=>client.tenantReport.downloadFinal({token}));
    const signedShare=await store.latestShare("fixture");
    const finalAt=new Date().toISOString();
    const key="properties/fixture/reports/fixture/tenant-final/final.pdf";
    await db.insert(schema.auditLog).values({id:"final-receipt-fixture",entityType:"tenant_review",entityId:signedShare!.id,action:"finalised",detail:JSON.stringify({key,at:finalAt})});
    await assert.rejects(()=>client.tenantReport.downloadFinal({token}),"An audit event alone must not expose an unlocked PDF.");
    await db.update(schema.reports).set({status:"signed",lockedAt:new Date(),pdfKey:"wrong.pdf"}).where(eq(schema.reports.id,"fixture"));
    await assert.rejects(()=>client.tenantReport.downloadFinal({token}),"A mismatching PDF must not be exposed.");
    await db.update(schema.reports).set({pdfKey:key}).where(eq(schema.reports.id,"fixture"));
    assert.equal((await client.tenantReport.get({token})).finalisedAt,finalAt);
    await client.tenantReport.downloadFinal({token});
    assert.deepEqual(signedReads.at(-1),{key,ttl:300,attachment:true});
    await assert.rejects(()=>client.tenantReport.downloadFinal({token:stale}));
    assert.equal(final.tenant.photos[0]?.assetId, photo.assetId);
    assert.equal(final.tenant.signature?.assetId, signature.assetId);
    await assert.rejects(() => client.tenantReport.save({ token, revision:final.revision, response }), (error: any) => error.code === "CONFLICT");

    const staff:AppRouterClient=createORPCClient(new RPCLink({
      url:"http://tenant-fixture.invalid/api/rpc",headers:()=>({authorization:"Bearer fixture-local-owner"}),
      fetch:async request=>app.fetch(request),
    }));
    await db.insert(schema.properties).values({id:"fixture",userId:ownerId,addressLine1:"1 Fictional Road",postcode:"AB1 2CD"});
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
    // Match the existing no-response finalisation state: completed + locked, not signed.
    await db.insert(schema.reports).values({id:"no-response",propertyId:"fixture",userId:ownerId,type:"check_in",status:"completed",tenantPresent:false});
    const noResponse=await store.issueTenantLink({schemaVersion:1,report:fixture.report},"no-response");
    const noShare=await store.latestShare("no-response");
    const due=new Date(Date.now()-60_000);
    const noKey="properties/fixture/reports/no-response/tenant-no-response/final.pdf";
    await db.update(schema.tenantReports).set({reviewDueAt:due}).where(eq(schema.tenantReports.id,noShare!.id));
    assert.equal((await client.tenantReport.get({token:noResponse.token})).status,"deadline_passed");
    await assert.rejects(()=>client.tenantReport.downloadFinal({token:noResponse.token}));
    await db.update(schema.reports).set({lockedAt:new Date(),pdfKey:noKey}).where(eq(schema.reports.id,"no-response"));
    await db.insert(schema.auditLog).values({id:"no-response-final-audit",entityType:"tenant_review",entityId:noShare!.id,action:"finalised_no_response",detail:JSON.stringify({key:noKey,at:finalAt,dueAt:due.toISOString()})});
    const expiredFinal=await client.tenantReport.get({token:noResponse.token});
    assert.equal(expiredFinal.status,"deadline_passed");
    assert.equal(expiredFinal.tenant.submittedAt,null);
    assert.equal(expiredFinal.finalisedAt,finalAt);
    await client.tenantReport.downloadFinal({token:noResponse.token});
    assert.deepEqual(signedReads.at(-1),{key:noKey,ttl:300,attachment:true});
    // The actual test endpoint may send only to the inspector account, never the tenant.
    const beforeTestReport=await db.select().from(schema.reports).where(eq(schema.reports.id,"absent"));
    assert.equal(await store.latestShare("absent"),undefined);
    await assert.rejects(()=>client.tenantReport.testEmail({reportId:"absent"}));
    const testSent=await staff.tenantReport.testEmail({reportId:"absent"});
    assert.equal(testSent.emailed,true);
    assert.equal(testSent.sentTo,"inspector@example.invalid");
    const testMail=messages.at(-1)!;
    assert.deepEqual(testMail.to,["inspector@example.invalid"]);
    assert(testMail.subject.startsWith("[TEST]"));
    assert(testMail.text.includes("Test invitation for your own review only")&&testMail.text.includes("1 Fictional Road"));
    const testToken=testMail.text.match(/\/t\/([A-Za-z0-9_-]{43})\?step=receipt/)?.[1];
    assert(testToken,"Email includes a functional test receipt URL");
    const trial=await client.tenantReport.get({token:testToken});
    assert.equal(trial.testMode,true);
    assert.equal(trial.report.reference,"absent");
    assert.equal(trial.finalisedAt,null);
    assert.equal(trial.receiptConfirmedAt,null);
    const testRow=await store.tenantShare(testToken);
    assert.equal(testRow.sourceReportId,null);
    assert.equal(testRow.submittedAt,null);
    assert(testRow.id.startsWith("test_"));
    const ack=await client.tenantReport.acknowledgeReceipt({token:testToken,acknowledged:true});
    assert.equal((await client.tenantReport.get({token:testToken})).receiptConfirmedAt,ack.receivedAt);
    await assert.rejects(()=>client.tenantReport.save({token:testToken,revision:0,response}));
    await assert.rejects(()=>client.tenantReport.submit({token:testToken,revision:0,response,accepted:true}));
    await assert.rejects(()=>client.tenantReport.saveSignature({token:testToken,png:ink.toString("base64")}));
    await assert.rejects(()=>client.tenantReport.savePhoto({token:testToken,image:picture.toString("base64")}));
    await assert.rejects(()=>client.tenantReport.downloadFinal({token:testToken}));
    assert.equal(await store.latestShare("absent"),undefined,"Test does not open a real tenant review.");
    assert.deepEqual(await db.select().from(schema.reports).where(eq(schema.reports.id,"absent")),beforeTestReport);
    assert.equal((await staff.signatures.list({reportId:"absent"})).length,0);
    await db.update(schema.tenantReports).set({reviewDueAt:new Date(Date.now()-1000)}).where(eq(schema.tenantReports.id,testRow.id));
    await assert.rejects(()=>client.tenantReport.get({token:testToken}));
    await assert.rejects(()=>client.tenantReport.acknowledgeReceipt({token:testToken,acknowledged:true}));
    await staff.tenantReport.testEmail({reportId:"absent"});
    assert.equal((await db.select().from(schema.tenantReports).where(eq(schema.tenantReports.id,testRow.id))).length,0);
    assert.equal(await store.latestShare("absent"),undefined);
    const msg=tenantInvitation("https://example.invalid/t/"+token,{address:"1 Fictional Road",reportType:"Check-In",reference:"CI-FICTIONAL",dueAt:"2027-07-01T13:25:00Z",tenantName:"Fictional <Tenant>",contactName:"Fixture Inspector",contactEmail:"inspector@example.invalid"});
    assert(msg.html.includes("?step=receipt")&&msg.html.includes("?step=review")&&msg.html.includes("Fictional &lt;Tenant&gt;"));
    assert(msg.text.includes("1 July 2027 at 14:25 (UK time)")&&msg.text.includes("does not imply that you agree"));
  } finally {
    globalThis.fetch=oldFetch;
    if(oldKey===undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY=oldKey;
    if(oldTemplateReady===undefined) delete process.env.REPORT_TEMPLATE_STORAGE_READY; else process.env.REPORT_TEMPLATE_STORAGE_READY=oldTemplateReady;
    await pg.close();
  }
}, 30_000);

