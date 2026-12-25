import { sendAdminMobilePush, sendAppleEnquiryPush, sendGoogleEnquiryPush } from "../lib/mobile-push";
import { ORPCError } from "@orpc/server";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { base } from "../__core/app";
import { db } from "../database";
import * as schema from "../database/schema";
import { BOOKING_TERMS_VERSION, PRIVACY_NOTICE_VERSION } from "../lib/booking-terms";
import { purgeExpiredBookingsSoon, scheduleBookingRetention } from "../lib/booking-retention";
import { NOTIFY_EMAIL, detailRows, emailShell, escapeHtml, notify } from "../lib/email";
import { newId } from "../lib/ids";
import { MAX_BATHROOMS, MAX_BEDROOMS, MAX_RECEPTION, roomsSummary } from "../lib/booking-rooms";
import {
  PROPERTY_COUNTRIES,
  formatSpanishAddress,
  mapLink,
  provinceName,
  spanishAddressSchema,
  spanishAddressToProperty,
} from "../lib/spain-address";
import { validateUkEnquirySlot } from "../lib/diary-time";
import { assertDiaryFree, checkedBookingSlot, inDiary, officeDiary } from "../lib/diary-guard";
import { bookingTimeZone, slotInstants } from "../lib/diary-time";
import { adminOnly } from "../middleware/auth";
import { type BookingRow, sendConfirmedEmail, sendDeclinedEmail, sendReceivedEmail, siteOrigin } from "../lib/booking-customer";

import { CHECK_IN_PDF_MAX_BYTES, CHECK_OUT_INSPECTION } from "../../shared/booking-check-in";
import { attachBookingCheckIn, bookingCheckInDownload, checkInTokenPattern, removeStagedCheckIn, reserveBookingCheckIn } from "../lib/booking-check-in";

import { decemberOfferNotes } from "../lib/december-offer";

export const BOOKING_STATUSES = ["new", "confirmed", "declined", "done"] as const;

const createInput = z
  .object({
  requestedDate: z.string().min(8).max(10),
  requestedTime: z.string().min(4).max(5),
  contactName: z.string().min(1, "Your name is required").max(160),
  contactEmail: z.string().email("Enter a valid email address").max(200),
  contactPhone: z.string().min(5, "A contact number is required").max(40),
  /** UK: one free-text line including the postcode. Spain: composed on the server from `propertyAddressEs`. */
  propertyAddress: z.string().max(300).optional().default(""),
  propertyCountry: z.enum(PROPERTY_COUNTRIES).optional().default("GB"),
  propertyAddressEs: spanishAddressSchema.optional().nullable(),
  bedrooms: z.number().int().min(0).max(MAX_BEDROOMS).optional().nullable(),
  bathrooms: z.number().int().min(0).max(MAX_BATHROOMS).optional().nullable(),
  receptionRooms: z.number().int().min(0).max(MAX_RECEPTION).optional().nullable(),
  furnishing: z.string().max(60).optional().nullable(),
  inspectionType: z.string().max(60).optional().nullable(),
  tenantName: z.string().max(160).optional().nullable(),
  tenantEmail: z.string().max(200).optional().nullable(),
  tenantPhone: z.string().max(40).optional().nullable(),
  accessNotes: z.string().max(2000).optional().nullable(),
  checkInUploadToken: z.string().regex(checkInTokenPattern).optional(),
  decemberOffer: z.boolean().optional().default(false),
  /** Explicit agreement captured in the booking pop-up — checked here, not just in the browser. */
  acceptTerms: z.literal(true, { message: "Please agree to the booking terms to continue." }),
  acceptPrivacy: z.literal(true, {
    message: "Please confirm you have read the privacy and data retention notice.",
  }),
  termsVersion: z.string().max(60),
  privacyNoticeVersion: z.string().max(60),
  /** Language the requester saw the form and terms in. */
  locale: z.enum(["en", "es"]).optional().default("en"),
})
  .superRefine((v, ctx) => {
    if (v.checkInUploadToken && v.inspectionType !== CHECK_OUT_INSPECTION) {
      ctx.addIssue({ code: "custom", path: ["checkInUploadToken"], message: "Previous check-in reports are for Check-Out enquiries." });
    }
    if (v.propertyCountry === "ES" && !v.propertyAddressEs) {
      ctx.addIssue({ code: "custom", path: ["propertyAddressEs"], message: "The property address is required" });
    }
    if (v.propertyCountry === "GB" && v.propertyAddress.trim().length < 4) {
      ctx.addIssue({ code: "custom", path: ["propertyAddress"], message: "The property address is required" });
    }
  });

scheduleBookingRetention();

/** Optional booked-in slot when the office confirms; defaults to the requested one. */
const slotInput = {
  confirmedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date").optional(),
  confirmedTime: z.string().regex(/^\d{2}:\d{2}$/, "Use a valid time").optional(),
  /** Email the requester about the change (booked in / declined). */
  notifyCustomer: z.boolean().optional().default(true),
};

async function findBooking(id: string) {
  const [row] = await db.select().from(schema.bookingRequests).where(eq(schema.bookingRequests.id, id));
  if (!row) throw new ORPCError("NOT_FOUND", { message: "Booking not found" });
  return row;
}

/** Sends "you're booked in" and records when, so the office can see it went. */
async function confirmAndEmail(row: BookingRow, headers: Headers) {
  const res = await sendConfirmedEmail(row, siteOrigin(headers));
  if (!res.sent) return { ...row, emailed: false };
  const [updated] = await db
    .update(schema.bookingRequests)
    .set({ confirmationSentAt: new Date() })
    .where(eq(schema.bookingRequests.id, row.id))
    .returning();
  return { ...updated, emailed: true };
}

type BookingFull = typeof schema.bookingRequests.$inferSelect;

/**
 * Turns a booking into a property owned by [userId], so it shows up in the inspector app (which
 * lists the signed-in person's own properties). Safe to call twice: a property already made for
 * this booking, or with the same first address line, is reused.
 */
async function createPropertyFromBooking(booking: BookingFull, userId: string) {
  const esAddress = booking.propertyCountry === "ES" ? booking.propertyAddressEs : null;
  const parts = booking.propertyAddress
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const postcodeRe = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
  let postcode = "";
  if (parts.length > 1 && postcodeRe.test(parts[parts.length - 1])) postcode = parts.pop()!;
  const city = parts.length > 1 ? parts.pop()! : null;
  const addressLine1 = parts.shift() ?? booking.propertyAddress;
  const addressLine2 = parts.length ? parts.join(", ") : null;
  const split = esAddress
    ? spanishAddressToProperty(esAddress)
    : { addressLine1, addressLine2, city, postcode: postcode.toUpperCase() || "—" };

  // Already made for this booking (by whoever owns it), or the same address for this owner.
  const [madeBefore] = await db
    .select({ id: schema.properties.id })
    .from(schema.properties)
    .where(eq(schema.properties.reference, booking.reference));
  if (madeBefore) return { propertyId: madeBefore.id, created: false };
  const existing = await db
    .select({ id: schema.properties.id })
    .from(schema.properties)
    .where(
      and(
        eq(schema.properties.userId, userId),
        eq(schema.properties.addressLine1, split.addressLine1),
      ),
    );
  if (existing.length) return { propertyId: existing[0].id, created: false };

  // An agency account with the booking contact's email gets this property in its portal.
  const [agency] = await db
    .select({ id: schema.profiles.id })
    .from(schema.profiles)
    .where(and(eq(schema.profiles.role, "agency"), sql`lower(${schema.profiles.email}) = ${booking.contactEmail.trim().toLowerCase()}`));

  const property = {
    id: newId("prp"),
    userId,
    agencyUserId: agency?.id ?? null,
    reference: booking.reference,
    ...split,
    furnishing: booking.furnishing,
    ...(booking.bedrooms != null ? { bedrooms: booking.bedrooms } : {}),
    ...(booking.bathrooms != null ? { bathrooms: booking.bathrooms } : {}),
    // The report template already includes one living room.
    ...(booking.receptionRooms != null ? { otherRooms: Math.max(0, booking.receptionRooms - 1) } : {}),
    tenantName: booking.tenantName,
    tenantEmail: booking.tenantEmail,
    landlordName: booking.contactName,
    landlordEmail: booking.contactEmail,
    notes: [
      `Booked online for ${booking.requestedDate} at ${booking.requestedTime}.`,
      booking.inspectionType ? `Requested: ${booking.inspectionType}.` : null,
      roomsSummary(booking) ? `Size given when booking: ${roomsSummary(booking)}.` : null,
      booking.accessNotes ? `Keys / access: ${booking.accessNotes}` : null,
      esAddress?.catastralRef ? `Catastral ref (building): ${esAddress.catastralRef}` : null,
      esAddress && mapLink(esAddress) ? `Map: ${mapLink(esAddress)}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
  };
  await db.insert(schema.properties).values(property);
  return { propertyId: property.id, created: true };
}

/**
 * Who a website booking belongs to: the office account named in BOOKING_OWNER_EMAIL, else the first
 * ADMIN_EMAILS address that has signed up, else any admin. Null when nobody has an account yet.
 */
async function bookingOwnerId(): Promise<string | null> {
  const named = [process.env.BOOKING_OWNER_EMAIL, ...(process.env.ADMIN_EMAILS ?? "").split(",")]
    .map((e) => e?.trim().toLowerCase())
    .filter((e): e is string => Boolean(e));
  for (const email of named) {
    const [row] = await db
      .select({ id: schema.profiles.id })
      .from(schema.profiles)
      .where(sql`lower(${schema.profiles.email}) = ${email}`);
    if (row) return row.id;
  }
  const [admin] = await db.select({ id: schema.profiles.id }).from(schema.profiles).where(eq(schema.profiles.role, "admin")).limit(1);
  return admin?.id ?? null;
}

function bookingReference() {
  return `BK-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export const bookings = {
  reserveCheckInUpload: base.input(z.object({
    email: z.string().email().max(200),
    sizeBytes: z.number().int().min(16).max(CHECK_IN_PDF_MAX_BYTES),
    inspectionType: z.literal(CHECK_OUT_INSPECTION),
  })).handler(({ input, context }) => {
    purgeExpiredBookingsSoon();
    return reserveBookingCheckIn(input.email, input.sizeBytes, context.headers);
  }),

  downloadCheckIn: adminOnly.input(z.object({ id: z.string().max(100) }))
    .handler(({ input }) => bookingCheckInDownload(input.id)),

  /** Public — submitted from the landing page by people without an account. */
  request: base.input(createInput).handler(async ({ input, context }) => {
    const { acceptTerms: _t, acceptPrivacy: _p, termsVersion, privacyNoticeVersion, decemberOffer, checkInUploadToken, ...fields } = input;
    if (termsVersion !== BOOKING_TERMS_VERSION || privacyNoticeVersion !== PRIVACY_NOTICE_VERSION) {
      throw new ORPCError("CONFLICT", {
        message: "Our booking terms have been updated. Please reload the page and review them before booking.",
      });
    }
    if (fields.propertyCountry === "GB") {
      const error = validateUkEnquirySlot(fields.requestedDate, fields.requestedTime, new Date());
      if (error) throw new ORPCError("BAD_REQUEST", { message: error });
    }
    purgeExpiredBookingsSoon();
    const es = fields.propertyCountry === "ES" ? fields.propertyAddressEs! : null;
    const row = {
      id: newId("bkg"),
      reference: bookingReference(),
      status: "new" as const,
      ...fields,
      accessNotes: decemberOfferNotes(fields.accessNotes,decemberOffer),
      propertyAddress: es ? formatSpanishAddress(es) : fields.propertyAddress.trim(),
      propertyAddressEs: es ? { ...es, postalCode: es.postalCode || null } : null,
      contactEmail: fields.contactEmail.trim().toLowerCase(),
      termsVersion,
      privacyNoticeVersion,
      termsAcceptedAt: new Date(),
    };
    const { saved, uploadId } = checkInUploadToken
      ? await db.transaction(async tx => {
          const [saved] = await tx.insert(schema.bookingRequests).values(row).returning();
          const uploadId = await attachBookingCheckIn(tx, checkInUploadToken, row.contactEmail, saved.id);
          return { saved, uploadId };
        })
      : { saved: (await db.insert(schema.bookingRequests).values(row).returning())[0], uploadId: null };

    if (uploadId) await removeStagedCheckIn(uploadId);

    const push = Promise.all([sendAdminMobilePush(), sendAppleEnquiryPush(), sendGoogleEnquiryPush()]);

    // The property appears in the inspector app straight away. The booking is already saved, so a
    // problem here is logged and the office can still use "convert" on the Bookings screen.
    try {
      const ownerId = await bookingOwnerId();
      if (ownerId) await createPropertyFromBooking(saved, ownerId);
    } catch (error) {
      console.error("Could not create the property for a booking", error instanceof Error ? error.name : "Unknown error");
    }

    // The office finds out the moment a request lands — the booking is already
    // saved, so a mail failure is logged rather than shown to the requester.
    const service = row.inspectionType?.trim() || "Inventory / inspection visit";
    await notify({
      to: NOTIFY_EMAIL,
      replyTo: row.contactEmail,
      subject: `${row.locale === "es" ? "[ES] " : ""}New booking ${row.reference} — ${service} — ${row.propertyAddress}`,
      html: emailShell(
        "New booking request",
        detailRows([
          ["Reference", row.reference],
          ["Service", service],
          ["Requested", `${row.requestedDate} at ${row.requestedTime}`],
          ["Property", row.propertyAddress],
          ["Country", es ? "Spain" : "United Kingdom"],
          ...(es
            ? ([
                ["Province", provinceName(es.provinceCode)],
                ["Postcode", es.postalCode || "Not given (optional in Spain)"],
                ["Catastral ref (building)", es.catastralRef],
                ["Map", mapLink(es)],
              ] as [string, string | null][])
            : []),
          ["Rooms", roomsSummary(row)],
          ["Furnishing", row.furnishing],
          ["Previous check-in report", uploadId ? "Available in Bookings" : null],
          ["Contact", row.contactName],
          ["Email", row.contactEmail],
          ["Phone", row.contactPhone],
          ["Tenant", row.tenantName],
          ["Tenant email", row.tenantEmail],
          ["Tenant phone", row.tenantPhone],
          ["Terms agreed", `${row.termsVersion} · ${row.privacyNoticeVersion} · ${row.termsAcceptedAt.toISOString()}`],
          ["Language", row.locale === "es" ? "Spanish (Español) — reply in Spanish if you can" : "English"],
        ]) +
          (row.accessNotes
            ? `<p style="margin:0 0 8px;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#5C5A6B">Keys / access notes</p>
  <p style="margin:0 0 16px;white-space:pre-wrap">${escapeHtml(row.accessNotes)}</p>`
            : "") +
          `<p style="margin:0;font-size:13px;color:#5C5A6B">Open the Bookings screen in In360View to confirm, decline, or turn this into a property.</p>`,
      ),
      text: [
        `New booking request ${row.reference}`,
        `Service: ${service}`,
        `Requested: ${row.requestedDate} at ${row.requestedTime}`,
        `Property: ${row.propertyAddress}`,
        `Contact: ${row.contactName} · ${row.contactEmail} · ${row.contactPhone}`,
        row.accessNotes ? `Access: ${row.accessNotes}` : null,
        uploadId ? "Previous check-in report: Available in Bookings" : null,
      ]
        .filter(Boolean)
        .join("\n"),
    });

    // The requester gets their own copy, with a private link to "My bookings".
    const ack = await sendReceivedEmail(saved, siteOrigin(context.headers));

    await push;
    return { id: row.id, reference: row.reference, emailed: ack.sent, checkInAttached: Boolean(uploadId) };
  }),

  list: adminOnly
    .input(
      z
        .object({
          status: z.enum(["all", ...BOOKING_STATUSES]).default("all"),
          limit: z.number().int().min(1).max(200).default(100),
          focusId: z.string().min(1).max(128).optional(),
        })
        .default({ status: "all", limit: 100 }),
    )
    .handler(async ({ input }) => {
      purgeExpiredBookingsSoon();
      const where = input.status === "all" ? undefined : eq(schema.bookingRequests.status, input.status);
      let rows = await db
        .select()
        .from(schema.bookingRequests)
        .where(where)
        .orderBy(...(input.status === "confirmed" ? [
          asc(sql`coalesce(${schema.bookingRequests.confirmedDate}, ${schema.bookingRequests.requestedDate})`),
          asc(sql`lpad(coalesce(${schema.bookingRequests.confirmedTime}, ${schema.bookingRequests.requestedTime}), 5, '0')`),
          asc(schema.bookingRequests.id),
        ] : [desc(schema.bookingRequests.createdAt)]))
        .limit(input.limit);
      // Calendar selections can refer to older visits outside the bounded status list.
      // This stays admin-only and respects the same status filter.
      if (input.focusId && !rows.some(row => row.id === input.focusId)) {
        const [focused] = await db.select().from(schema.bookingRequests)
          .where(and(eq(schema.bookingRequests.id, input.focusId), where)).limit(1);
        if (focused) rows = [focused, ...rows].slice(0, input.limit);
      }

      const counts = await db
        .select({ status: schema.bookingRequests.status, n: sql<number>`count(*)` })
        .from(schema.bookingRequests)
        .groupBy(schema.bookingRequests.status);

      const byStatus: Record<string, number> = { all: 0 };
      for (const s of BOOKING_STATUSES) byStatus[s] = 0;
      for (const c of counts) {
        byStatus[c.status] = Number(c.n);
        byStatus.all += Number(c.n);
      }
      const ids = rows.map(b => b.id);
      const attached = ids.length ? await db
        .select({ bookingId: schema.bookingCheckInUploads.bookingId })
        .from(schema.bookingCheckInUploads)
        .where(inArray(schema.bookingCheckInUploads.bookingId, ids)) : [];
      const withCheckIn = new Set(attached.map(a => a.bookingId));
      return { bookings: rows.map(row => ({ ...row, checkInAttached: withCheckIn.has(row.id) })), counts: byStatus };
    }),

  /** Confirmed office visits only, scoped by actual appointment dates (not enquiry creation). */
  diary: adminOnly.input(z.object({ from: z.number().int(), to: z.number().int() })).handler(async ({ input }) => {
    const from = new Date(input.from), to = new Date(input.to);
    if (!Number.isFinite(+from) || !Number.isFinite(+to) || +to <= +from || +to - +from > 93 * 86_400_000) {
      throw new ORPCError("BAD_REQUEST", { message: "Choose a valid diary range of at most 93 days." });
    }
    const b = schema.bookingRequests;
    const day = sql<string>`coalesce(${b.confirmedDate}, ${b.requestedDate})`;
    const rows = await db.select({
      id: b.id, reference: b.reference, status: b.status, address: b.propertyAddress,
      inspectionType: b.inspectionType, country: b.propertyCountry, date: day,
      time: sql<string>`coalesce(${b.confirmedTime}, ${b.requestedTime})`,
    }).from(b).where(sql`${b.status} in ('confirmed', 'done')
      and ${day} between ${new Date(+from - 86_400_000).toISOString().slice(0, 10)}
      and ${new Date(+to + 86_400_000).toISOString().slice(0, 10)}`);
    return rows.flatMap(({ date, time, country, ...row }) => {
      const start = slotInstants(date, time, bookingTimeZone(country)).sort((a, b) => a - b)[0];
      return start !== undefined && start >= +from && start < +to ? [{ ...row, scheduledFor: start }] : [];
    }).sort((a, b) => a.scheduledFor - b.scheduledFor || a.id.localeCompare(b.id));
  }),

  get: adminOnly.input(z.object({ id: z.string() })).handler(async ({ input }) => {
    const [row] = await db
      .select()
      .from(schema.bookingRequests)
      .where(eq(schema.bookingRequests.id, input.id));
    if (!row) throw new ORPCError("NOT_FOUND", { message: "Booking not found" });
    return row;
  }),

  update: adminOnly
    .input(
      z.object({
        id: z.string(),
        status: z.enum(BOOKING_STATUSES).optional(),
        internalNotes: z.string().max(2000).optional().nullable(),
        expectedStatus: z.enum(BOOKING_STATUSES).optional(),
        ...slotInput,
      }),
    )
    .handler(async ({ input, context }) => {
      const { id, notifyCustomer, expectedStatus, ...patch } = input;
      const { before, row, moved } = await inDiary(officeDiary, async tx => {
        const [before] = await tx.select().from(schema.bookingRequests).where(eq(schema.bookingRequests.id, id));
        if (!before) throw new ORPCError("NOT_FOUND", { message: "Booking not found" });
        if (expectedStatus && before.status !== expectedStatus) {
          throw new ORPCError("CONFLICT", { message: "This request changed while you were viewing it. Refresh bookings and review its current status." });
        }
        const nextStatus = patch.status ?? before.status;
        if (nextStatus === "done" && before.status !== "confirmed" && before.status !== "done") {
          throw new ORPCError("BAD_REQUEST", { message: "Confirm an enquiry before marking it completed." });
        }
        if ((patch.confirmedDate || patch.confirmedTime) && nextStatus !== "confirmed") {
          throw new ORPCError("BAD_REQUEST", { message: "Only a confirmed inspection can have its appointment changed." });
        }
        const date = patch.confirmedDate ?? before.confirmedDate ?? before.requestedDate;
        const time = (patch.confirmedTime ?? before.confirmedTime ?? before.requestedTime).padStart(5, "0");
        const moved = before.status === "confirmed" && nextStatus === "confirmed" &&
          (date !== (before.confirmedDate ?? before.requestedDate) ||
            time !== (before.confirmedTime ?? before.requestedTime).padStart(5, "0"));
        const reserving = nextStatus === "confirmed" && (before.status !== "confirmed" || moved);
        if (reserving) {
          const start = checkedBookingSlot(date, time, before.propertyCountry);
          if (moved && notifyCustomer && Math.min(start, checkedBookingSlot(
              before.confirmedDate ?? before.requestedDate, before.confirmedTime ?? before.requestedTime, before.propertyCountry,
            )) < Date.now() + 6 * 3_600_000) {
            throw new ORPCError("CONFLICT", { message: "Less than six hours' notice. Contact the customer directly before saving without an automatic email." });
          }
          await assertDiaryFree(tx, officeDiary, start, { bookingId: id });
        }
        const [row] = await tx.update(schema.bookingRequests)
          .set({ ...patch, ...(reserving ? { confirmedDate: date, confirmedTime: time, confirmationSentAt: null } : {}), updatedAt: new Date() })
          .where(eq(schema.bookingRequests.id, id))
          .returning();
        if (!row) throw new ORPCError("NOT_FOUND", { message: "Booking not found" });
        return { before, row, moved };
      });

      let emailed: boolean | null = null;
      if (notifyCustomer) {
        if (row.status === "confirmed" && (before.status !== "confirmed" || moved)) {
          return confirmAndEmail(row, context.headers);
        }
        if (row.status === "declined" && before.status !== row.status) emailed = (await sendDeclinedEmail(row)).sent;
      }
      return { ...row, emailed };
    }),

  /** Re-sends the "you're booked in" email, e.g. after the customer lost it. */
  resendConfirmation: adminOnly.input(z.object({ id: z.string() })).handler(async ({ input, context }) => {
    const row = await findBooking(input.id);
    if (row.status !== "confirmed") {
      throw new ORPCError("BAD_REQUEST", { message: "Only confirmed bookings have a confirmation to send." });
    }
    return confirmAndEmail(row, context.headers);
  }),

  remove: adminOnly.input(z.object({ id: z.string() })).handler(async ({ input }) => {
    await inDiary(officeDiary, tx => tx.delete(schema.bookingRequests).where(eq(schema.bookingRequests.id, input.id)));
    return { ok: true };
  }),

  /**
   * Turns a booking into a real property record so the clerk can start an
   * inspection from it. Address is stored as one line by the public form, so the
   * trailing comma-separated parts become the town and postcode where possible.
   */
  convert: adminOnly.input(z.object({ id: z.string(), ...slotInput })).handler(async ({ input, context }) => {
    const { found, booking } = await inDiary(officeDiary, async tx => {
      const [found] = await tx.select().from(schema.bookingRequests).where(eq(schema.bookingRequests.id, input.id));
      if (!found) throw new ORPCError("NOT_FOUND", { message: "Booking not found" });
      if (found.status === "done") throw new ORPCError("CONFLICT", { message: "This inspection is already completed." });
      const date = input.confirmedDate ?? found.confirmedDate ?? found.requestedDate;
      const time = (input.confirmedTime ?? found.confirmedTime ?? found.requestedTime).padStart(5, "0");
      const same = date === (found.confirmedDate ?? found.requestedDate) &&
        time === (found.confirmedTime ?? found.requestedTime).padStart(5, "0");
      if (found.status === "confirmed") {
        if (!same) throw new ORPCError("CONFLICT", { message: "Use Reschedule to change an already confirmed inspection." });
        return { found, booking: found };
      }
      await assertDiaryFree(tx, officeDiary, checkedBookingSlot(date, time, found.propertyCountry), { bookingId: input.id });
      const [booking] = await tx.update(schema.bookingRequests)
        .set({ status: "confirmed", confirmedDate: date, confirmedTime: time, confirmationSentAt: null, updatedAt: new Date() })
        .where(eq(schema.bookingRequests.id, found.id)).returning();
      if (!booking) throw new ORPCError("NOT_FOUND", { message: "Booking not found" });
      return { found, booking };
    });
    const alreadyConfirmed = found.status === "confirmed";
    const emailed =
      input.notifyCustomer && !alreadyConfirmed ? (await confirmAndEmail(booking, context.headers)).emailed : null;

    const made = await createPropertyFromBooking(booking, context.user.id);
    return { propertyId: made.propertyId, created: made.created, emailed };
  }),
};
