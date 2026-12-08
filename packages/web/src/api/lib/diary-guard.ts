import { ORPCError } from "@orpc/server";
import { and, eq, gte, lt, inArray, or, sql } from "drizzle-orm";
import { db } from "../database";
import { bookingRequests, profiles, scheduledInspections } from "../database/schema";
import { adminEmails } from "../middleware/auth";
import { OFFICE_CONFLICT, OFFICE_GAP, PERSONAL_GAP, SLOT_CONFLICT, bookingTimeZone, slotInstants, slotsConflict } from "./diary-time";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Scope = { office: true } | { office: false; userId: string };
export const officeDiary = { office: true } as const;

// All scheduling writers take the same transaction-scoped lock for the office.
// Other accounts lock independently. READ COMMITTED reads after acquiring the lock
// see the previously committed reservation, even across different API workers.
export function inDiary<T>(scope: Scope, task: (tx: Tx) => Promise<T>) {
  return db.transaction(async tx => {
    const key = scope.office ? "in360view:office-diary" : "in360view:personal-diary:" + scope.userId;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
    return task(tx);
  }, { isolationLevel: "read committed" });
}

export async function assertDiaryFree(tx: Tx, scope: Scope, when: number, skip: { bookingId?: string; scheduleId?: string } = {}) {
  const gap = scope.office ? OFFICE_GAP : PERSONAL_GAP;
  const s = scheduledInspections;
  const owned = scope.office
    ? or(eq(profiles.role, "admin"), inArray(sql<string>`lower(${profiles.email})`, [...adminEmails()]))
    : eq(s.userId, scope.userId);
  const schedules = await tx.select({ id: s.id, when: s.scheduledFor })
    .from(s).leftJoin(profiles, sql`${profiles.id}::text = ${s.userId}`)
    .where(and(owned, inArray(s.status, ["scheduled", "completed"]),
      gte(s.scheduledFor, new Date(when - gap)), lt(s.scheduledFor, new Date(when + gap))));
  if (schedules.some(row => row.id !== skip.scheduleId && slotsConflict(+new Date(row.when), when, gap))) {
    throw new ORPCError("CONFLICT", { message: scope.office ? OFFICE_CONFLICT : SLOT_CONFLICT });
  }
  if (!scope.office) return;
  const b = bookingRequests;
  const slotDay = sql<string>`coalesce(${b.confirmedDate}, ${b.requestedDate})`;
  const nearby = await tx.select({
    id: b.id, date: slotDay, time: sql<string>`coalesce(${b.confirmedTime}, ${b.requestedTime})`, country: b.propertyCountry,
  }).from(b).where(and(inArray(b.status, ["confirmed", "done"]),
    gte(slotDay, new Date(when - 86_400_000).toISOString().slice(0, 10)),
    lt(slotDay, new Date(when + 2 * 86_400_000).toISOString().slice(0, 10))));
  if (nearby.some(row => row.id !== skip.bookingId &&
    slotInstants(row.date, row.time, bookingTimeZone(row.country)).some(start => slotsConflict(start, when, gap)))) {
    throw new ORPCError("CONFLICT", { message: OFFICE_CONFLICT });
  }
}

export function checkedBookingSlot(date: string, time: string, country?: string | null) {
  const candidates = slotInstants(date, time, bookingTimeZone(country));
  if (candidates.length !== 1) {
    throw new ORPCError("BAD_REQUEST", { message: "Choose a valid, unambiguous date and time in the property's local time zone." });
  }
  return candidates[0]!;
}
