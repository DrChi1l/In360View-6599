/**
 * Run against a new disposable loopback PostgreSQL database:
 * cd packages/web && bun drizzle-kit export --config drizzle.config.ts > /tmp/diary-schema.sql
 * DATABASE_URL=postgres://agent@127.0.0.1:55432/postgres DIARY_TEST_SCHEMA=/tmp/diary-schema.sql bun tests/diary-rpc.integration.ts
 */
import assert from "node:assert/strict";
import postgres from "postgres";
import { generateKeyPair, SignJWT, exportJWK } from "jose";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";

const database = new URL(process.env.DATABASE_URL ?? "about:blank");
if (database.hostname !== "127.0.0.1" || !process.env.DIARY_TEST_SCHEMA) {
  throw new Error("Use only a fresh, disposable loopback database with DIARY_TEST_SCHEMA.");
}
const db = postgres(database.href);
const { publicKey, privateKey } = await generateKeyPair("ES256");
const publicJwk = { ...await exportJWK(publicKey), kid: "diary-fixture", alg: "ES256" };
const identity = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => Response.json({ keys: [publicJwk] }) });
process.env.SUPABASE_URL = identity.url.origin;
process.env.ADMIN_EMAILS = "";
delete process.env.RESEND_API_KEY;

try {
  const [{ createApp }, { bookings }, { properties }, { portal }] = await Promise.all([
    import("../src/api/__core/app"), import("../src/api/routes/bookings"),
    import("../src/api/routes/properties"), import("../src/api/routes/portal"),
  ]);
  // Fetch directly through the same Hono + oRPC mount used by web and mobile.
  const handler = createApp({ bookings, properties, portal });
  type Router = typeof bookings;
  type Client = import("@orpc/server").RouterClient<{ bookings: Router; properties: typeof properties; portal: typeof portal }>;

  await db.unsafe(await Bun.file(process.env.DIARY_TEST_SCHEMA).text());
  async function as(id: string, role: string, email: string) {
    await db`insert into profiles(id,email,name,role,created_at,updated_at) values(${id},${email},${role},${role},now(),now())`;
    await db`insert into properties(id,user_id,address_line1,postcode,created_at,updated_at) values(${id},${id},${role},'HP11 1BU',now(),now())`;
    const token = await new SignJWT({ email }).setProtectedHeader({ alg: "ES256", kid: "diary-fixture" })
      .setIssuer(identity.url.origin + "/auth/v1").setSubject(id).setAudience("authenticated")
      .setExpirationTime("10m").sign(privateKey);
    return createORPCClient<Client>(new RPCLink({ url: "http://in360view.example/api/rpc",
      headers: { authorization: `Bearer ${token}` }, fetch: r => handler.fetch(r) }));
  }
  const adminId = "00000000-0000-0000-0000-000000000001";
  const clerkId = "00000000-0000-0000-0000-000000000002";
  const agencyId = "00000000-0000-0000-0000-000000000003";
  const landlordId = "00000000-0000-0000-0000-000000000004";
  const [admin, clerk, agency, landlord] = await Promise.all([
    as(adminId, "admin", "admin@example.test"), as(clerkId, "clerk", "clerk@example.test"),
    as(agencyId, "agency", "agency@example.test"), as(landlordId, "landlord", "landlord@example.test"),
  ]);
  async function seed(id: string, time: string, email = "agency@example.test", status = "new", date = "2027-07-12") {
    await db`insert into booking_requests(
      id,reference,status,requested_date,requested_time,property_address,property_country,
      contact_name,contact_email,contact_phone,internal_notes,created_at,updated_at
    ) values(${id},${id},${status},${date},${time},'Fictional property','GB','Fixture',${email},
      '00000000','never visible to customers',now(),now())`;
  }
  const at = (time: string) => Date.parse("2027-07-12T" + time + ":00Z");
  const range = { from: at("00:00"), to: at("23:59") };
  const confirm = (id: string) => admin.bookings.update({ id, status: "confirmed", notifyCustomer: false });
  const pin = (client: Client, id: string, time: string) =>
    client.properties.schedule({ propertyId: id, type: "mid_term", scheduledFor: at(time) });
  function onlyOne(results: PromiseSettledResult<unknown>[]) {
    assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
    const rejected = results.find(r => r.status === "rejected") as PromiseRejectedResult;
    assert.equal(rejected.reason.code, "CONFLICT");
  }
  await seed("first", "9:00");
  await seed("second", "09:00");
  const concurrent = await Promise.allSettled([confirm("first"), confirm("second")]);
  onlyOne(concurrent);
  const bookedId = concurrent[0]?.status === "fulfilled" ? "first" : "second";
  const pendingId = bookedId === "first" ? "second" : "first";

  assert.deepEqual((await admin.bookings.diary(range)).map(r => r.id), [bookedId]);
  await assert.rejects(agency.bookings.diary(range), { code: "FORBIDDEN" });
  await assert.rejects(clerk.bookings.list({ status: "all", limit: 10 }), { code: "FORBIDDEN" });
  await assert.rejects(pin(admin, adminId, "10:59"), { code: "CONFLICT" });
  const noon = await pin(admin, adminId, "11:00"); // 12:00 UK, exactly three hours later
  await assert.rejects(admin.bookings.update({
    id: bookedId, confirmedTime: "10:00", notifyCustomer: false,
  }), { code: "CONFLICT" });
  assert.equal((await admin.bookings.get({ id: bookedId })).confirmedTime, "09:00");
  await assert.rejects(admin.bookings.convert({
    id: pendingId, notifyCustomer: false,
  }), { code: "CONFLICT" });
  assert.equal((await admin.bookings.get({ id: pendingId })).status, "new");
  await assert.rejects(admin.properties.reschedule({
    id: noon.id, type: "mid_term", notes: null, scheduledFor: at("09:00"),
  }), { code: "CONFLICT" });

  await seed("cross-source", "15:00", "landlord@example.test");
  onlyOne(await Promise.allSettled([confirm("cross-source"), pin(admin, adminId, "14:00")]));
  await admin.properties.cancelSchedule({ id: noon.id });
  assert.ok(await pin(admin, adminId, "11:00"));

  onlyOne(await Promise.allSettled([pin(clerk, clerkId, "08:00"), pin(clerk, clerkId, "08:00")]));
  assert.ok(await pin(agency, agencyId, "08:00"));
  assert.ok(await pin(landlord, landlordId, "08:00"));
  const [ownAgency, ownLandlord, ownClerk] = await Promise.all([
    agency.portal.requests(), landlord.portal.requests(), clerk.portal.requests(),
  ]);
  assert.deepEqual(new Set(ownAgency.map(r => r.id)), new Set(["first", "second"]));
  assert.deepEqual(ownLandlord.map(r => r.id), ["cross-source"]);
  assert.equal(ownClerk.length, 0);
  assert.ok(!JSON.stringify(ownAgency).includes("never visible to customers"));
  assert.deepEqual((await agency.properties.listSchedules(range)).map(r => r.propertyId), [agencyId]);
  await assert.rejects(agency.properties.schedule({ propertyId: agencyId, type: "check_in", scheduledFor: at("20:00") }), { code: "FORBIDDEN" });
  // The native enquiry actions use the same RPC for the requested or a different slot.
  const mobileConfirm = (id: string, date: string, time: string) =>
    admin.bookings.update({ id, status: "confirmed", expectedStatus: "new",
      confirmedDate: date, confirmedTime: time, notifyCustomer: true });
  await seed("mobile-primary", "9:00", "mobile@example.test", "new", "2027-07-13");
  const requested = await mobileConfirm("mobile-primary", "2027-07-13", "09:00");
  assert.equal(requested.status, "confirmed");
  assert.equal(requested.emailed, false); // No provider used by this disposable integration run.
  await seed("mobile-alternative", "09:00", "mobile@example.test");
  await assert.rejects(mobileConfirm("mobile-alternative", "2027-07-13", "11:59"), { code: "CONFLICT" });
  assert.equal((await admin.bookings.get({ id: "mobile-alternative" })).status, "new");
  await assert.rejects(agency.bookings.update({ id: "mobile-alternative", status: "confirmed",
    expectedStatus: "new", confirmedDate: "2027-07-13", confirmedTime: "12:00", notifyCustomer: true }), { code: "FORBIDDEN" });
  const alternate = await mobileConfirm("mobile-alternative", "2027-07-13", "12:00");
  assert.equal(alternate.requestedDate, "2027-07-12");
  assert.equal(alternate.confirmedDate, "2027-07-13");
  assert.equal(alternate.confirmedTime, "12:00");
  assert.equal(alternate.confirmationSentAt, null);
  await assert.rejects(mobileConfirm("mobile-alternative", "2027-07-13", "15:00"), { code: "CONFLICT" });
  assert.equal((await admin.bookings.get({ id: "mobile-alternative" })).confirmedTime, "12:00");
  console.log("PASS: two simultaneous confirmations; cross-source race; reschedule and convert conflict; 3-hour boundary; cancellation; workspace isolation and role checks; mobile enquiry alternate slot, stale confirmation, and failed email status.");
} finally {
  identity.stop(true);
  await db.end();
  const { db: appDb } = await import("../src/api/database");
  await appDb.$client.end();
}
