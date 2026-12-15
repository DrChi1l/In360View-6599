import assert from "node:assert/strict";
import { mock, test } from "bun:test";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { getTableColumns, getTableName } from "drizzle-orm";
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
const assets = new Map<string, Uint8Array>();
let shouldFailSignatureOnce = true;
mock.module("../src/api/database", () => ({ db }));
mock.module("../src/api/lib/s3", () => ({
  s3: { send: async () => { throw new Error("Unexpected storage request"); } },
  presignGet: async () => "https://tenant-fixture.invalid/photo",
  presignPut: async () => { throw new Error("Unexpected direct upload"); },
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
}));

test("Tenant photo and signature persist across draft reload and immutable signed submission", async () => {
  try {
    for (const table of [schema.tenantReports,schema.tenantAssets,schema.tenantRateLimits]) {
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
    const { token } = await link.json() as { token: string };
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
    await client.tenantReport.submit({ token, revision:saved.revision, response, accepted:true });
    const final = await client.tenantReport.get({ token });
    assert.equal(final.status, "submitted");
    assert.equal(final.tenant.photos[0]?.assetId, photo.assetId);
    assert.equal(final.tenant.signature?.assetId, signature.assetId);
    await assert.rejects(() => client.tenantReport.save({ token, revision:final.revision, response }), (error: any) => error.code === "CONFLICT");
  } finally {
    await pg.close();
  }
}, 30_000);
