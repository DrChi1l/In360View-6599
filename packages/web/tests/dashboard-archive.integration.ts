import assert from "node:assert/strict";
import { mock, test } from "bun:test";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { getTableColumns, getTableName } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import type { AppRouterClient } from "../src/api";
import * as schema from "../src/api/database/schema";
import { archiveRow } from "../src/api/lib/report-archive";

const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const pg = new PGlite();
const db = drizzle(pg, { schema });
mock.module("../src/api/database", () => ({ db }));
mock.module("../src/api/lib/supabase-auth", () => ({
  verifyAccessToken: async (headers: Headers) => {
    const id = headers.get("authorization")?.slice(7);
    return id && [owner, other].includes(id) ? { id, email: id + "@example.invalid" } : null;
  },
}));
const qi = (v: string) => '"' + v.replaceAll('"', '""') + '"';

test("workload and recent reports exclude archived properties, archived reports and pending imports", async () => {
  try {
    for (const table of [schema.profiles, schema.auditLog, schema.properties, schema.reports,
      schema.rooms, schema.photos, schema.scheduledInspections]) {
      const columns = Object.values(getTableColumns(table)).map(c =>
        qi(c.name) + " " + c.getSQLType() + (c.primary ? " PRIMARY KEY" : ""));
      await pg.exec("CREATE TABLE " + qi(getTableName(table)) + " (" + columns.join(", ") + ")");
    }
    for (const id of [owner, other]) {
      await db.insert(schema.profiles).values({ id, name: "Fixture", email: id + "@example.invalid", role: "clerk", disabled: false });
    }
    const active = "prp_111111111", parked = "prp_222222222", stranger = "prp_333333333";
    await db.insert(schema.properties).values([
      { id: active, userId: owner, addressLine1: "Active fixture", postcode: "AB1 2CD", archived: false },
      { id: parked, userId: owner, addressLine1: "Archived fixture", postcode: "AB1 2CD", archived: true },
      { id: stranger, userId: other, addressLine1: "Other fixture", postcode: "AB1 2CD", archived: false },
    ]);
    await pg.exec(`INSERT INTO reports (id,property_id,user_id,type,status) VALUES
      ('draft','${active}','${owner}','check_in','draft'),
      ('archived-draft','${active}','${owner}','check_in','draft'),
      ('skipped-import','${active}','${owner}','check_in','draft'),
      ('done','${parked}','${owner}','check_in','completed'),
      ('signed','${parked}','${owner}','check_in','signed'),
      ('archived-signed','${parked}','${owner}','check_in','signed'),
      ('other-owner','${stranger}','${other}','check_in','draft');`);
    await db.insert(schema.auditLog).values([
      archiveRow("archived-draft", owner),
      archiveRow("archived-signed", owner),
      { id: "offline-import:skipped-import", entityType: "offline_import", entityId: "skipped-import", userId: owner, action: "pending" },
    ]);
    const { default: app } = await import("../src/api");
    const staff: AppRouterClient = createORPCClient(new RPCLink({
      url: "http://dashboard-fixture.invalid/api/rpc",
      headers: { authorization: "Bearer " + owner },
      fetch: async req => app.fetch(req),
    }));
    const check = async (expected: [number, number, number], ids: string[], properties: number) => {
      for (const input of [{ mobileWorkspace: true }, { mobileWorkspace: false }, undefined]) {
        const state = await staff.dashboard.summary(input);
        const [drafts, completed, signed] = expected;
        assert.deepEqual(state.reports, { drafts, completed, signed, total: drafts + completed + signed });
        assert.deepEqual(state.recentReports.map(r => r.id).sort(), ids.slice().sort());
        assert.equal(state.properties.active, properties);
      }
    };
    await check([1, 0, 0], ["draft"], 1);
    await staff.properties.setArchived({ id: active, archived: true });
    await check([0, 0, 0], [], 0);
    await staff.properties.setArchived({ id: parked, archived: false });
    await check([0, 1, 1], ["done", "signed"], 1);
    await staff.reports.restoreArchived({ id: "archived-signed" });
    await check([0, 1, 2], ["done", "signed", "archived-signed"], 1);
    assert.equal((await db.select().from(schema.reports)).length, 7);
  } finally {
    await pg.close();
  }
}, 30_000);
