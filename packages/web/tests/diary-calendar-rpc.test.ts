import { expect, mock, test } from "bun:test";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { getTableColumns, getTableName } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "../src/api/database/schema";
import type { AppRouterClient } from "../src/api";

const pg = new PGlite(), db = drizzle(pg, { schema });
const operator = "00000000-0000-4000-8000-000000000001";
const clerk = "00000000-0000-4000-8000-000000000002";
mock.module("../src/api/database", () => ({ db }));
mock.module("../src/api/lib/supabase-auth", () => ({
  verifyAccessToken: async (h: Headers) => {
    const id = h.get("authorization")?.slice(7);
    return id && [operator, clerk].includes(id) ? { id, email: id + "@example.invalid" } : null;
  },
}));
mock.module("../src/api/lib/booking-retention", () => ({ purgeExpiredBookingsSoon: () => {}, scheduleBookingRetention: () => {} }));
const qi = (v: string) => '"' + v.replaceAll('"', '""') + '"';

test("calendar focus reaches a booking outside the bounded list and preserves status and access checks", async () => {
  try {
    for (const table of [schema.profiles, schema.bookingRequests, schema.bookingCheckInUploads]) {
      const cols = Object.values(getTableColumns(table)).map(c => qi(c.name) + " " + c.getSQLType() + (c.primary ? " PRIMARY KEY" : "") +
        (typeof c.default === "number" || typeof c.default === "boolean" ? " DEFAULT " + String(c.default) : c.hasDefault && c.getSQLType().startsWith("timestamp") ? " DEFAULT now()" : ""));
      await pg.exec("CREATE TABLE " + qi(getTableName(table)) + " (" + cols.join(",") + ")");
    }
    for (const [id, role] of [[operator, "admin"], [clerk, "clerk"]] as const) await db.insert(schema.profiles).values({ id, role, name: "Fixture", email: id + "@example.invalid", disabled: false });
    for (const [id, status, createdAt] of [
      ["old-completed", "done", new Date("2026-12-01")],
      ["new-completed", "done", new Date("2026-12-15")],
      ["pending", "new", new Date("2026-12-16")],
    ] as const) await db.insert(schema.bookingRequests).values({ id, reference: id, status, requestedDate: "2026-12-19", requestedTime: "09:00", contactName: "Fixture", contactEmail: "fixture@example.invalid", contactPhone: "00000000", propertyAddress: "Fictional property", createdAt });
    const { createApp } = await import("../src/api/__core/app");
    const { bookings } = await import("../src/api/routes/bookings");
    const app = createApp({ bookings });
    const connect = (id: string): AppRouterClient => createORPCClient(new RPCLink({ url: "http://fixture.invalid/api/rpc", headers: { authorization: "Bearer " + id }, fetch: async req => app.fetch(req) }));
    const admin = connect(operator), other = connect(clerk);
    expect((await admin.bookings.list({ status: "done", limit: 1 })).bookings.map(b => b.id)).toEqual(["new-completed"]);
    const focused = await admin.bookings.list({ status: "done", limit: 1, focusId: "old-completed" });
    expect(focused.bookings.map(b => b.id)).toEqual(["old-completed"]);
    expect(focused.counts.done).toBe(2);
    expect(focused.counts.all).toBe(3);
    expect((await admin.bookings.list({ status: "new", limit: 1, focusId: "old-completed" })).bookings.map(b => b.id)).toEqual(["pending"]);
    expect((await admin.bookings.list({ status: "all", limit: 1, focusId: "old-completed" })).bookings.map(b => b.id)).toEqual(["old-completed"]);
    await expect(other.bookings.list({ status: "done", limit: 1, focusId: "old-completed" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const visits = await admin.bookings.diary({ from: Date.parse("2026-12-01"), to: Date.parse("2027-01-01") });
    expect(visits.map(v => v.id).sort()).toEqual(["new-completed", "old-completed"]);
    await expect(other.bookings.diary({ from: Date.parse("2026-12-01"), to: Date.parse("2027-01-01") })).rejects.toMatchObject({ code: "FORBIDDEN" });
  } finally { await pg.close(); }
}, 30_000);
