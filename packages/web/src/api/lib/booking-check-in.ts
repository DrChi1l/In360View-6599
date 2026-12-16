import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt, or } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { db } from "../database";
import { bookingCheckInUploads as uploads } from "../database/schema";
import { CHECK_IN_PDF_MIME } from "../../shared/booking-check-in";
import { deletePrivateObject, getBoundedObject, presignGet, presignSizedPut, putObject } from "./s3";
import { tenantLimit } from "./tenant-store";
import { hasPdfEnvelope } from "./booking-check-in-pdf";

const uploadSeconds = 300;
const graceMs = 60 * 60_000;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const contactHash = (email: string, token: string) => hash(`${token}:${email.trim().toLowerCase()}`);
const prefix = "booking-check-in";
const stageKey = (id: string) => `${prefix}/staged/${id}.pdf`;
const finalKey = (id: string) => `${prefix}/attached/${id}.pdf`;
export const checkInTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export async function reserveBookingCheckIn(email: string, sizeBytes: number, headers: Headers) {
  await tenantLimit(headers, "booking-check-in-reserve-email", 5, email.trim().toLowerCase());
  await tenantLimit(headers, "booking-check-in-reserve", 20);
  const id = randomBytes(18).toString("hex");
  const token = randomBytes(32).toString("base64url");
  const uploadUrl = await presignSizedPut(stageKey(id), CHECK_IN_PDF_MIME, sizeBytes, uploadSeconds);
  await db.insert(uploads).values({
    id, sizeBytes, tokenHash: hash(token), contactHash: contactHash(email, token),
    expiresAt: new Date(Date.now() + uploadSeconds * 1_000),
  });
  return { token, uploadUrl };
}


type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function attachBookingCheckIn(tx: Transaction, token: string, email: string, bookingId: string) {
  // Serialises replays and makes attachment visibility atomic with creation of the booking.
  const [row] = await tx.select().from(uploads)
    .where(and(eq(uploads.tokenHash, hash(token)), eq(uploads.contactHash, contactHash(email, token)),
      isNull(uploads.bookingId), gt(uploads.expiresAt, new Date())))
    .for("update");
  if (!row) throw new ORPCError("BAD_REQUEST", { message: "The PDF upload expired or was already used. Please try again." });
  let bytes: Uint8Array;
  try {
    bytes = await getBoundedObject(stageKey(row.id), row.sizeBytes, CHECK_IN_PDF_MIME);
  } catch {
    throw new ORPCError("BAD_REQUEST", { message: "We couldn't verify the PDF upload. Try again or send the enquiry without it." });
  }
  if (!hasPdfEnvelope(bytes)) {
    throw new ORPCError("BAD_REQUEST", { message: "This file isn't a readable PDF. Choose another copy." });
  }
  // Never serve the staged object: the browser can still overwrite it until its PUT expires.
  try {
    await putObject(finalKey(row.id), bytes, CHECK_IN_PDF_MIME, AbortSignal.timeout(15000));
  } catch {
    throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "We couldn't save the PDF. Try again or send the enquiry without it." });
  }
  await tx.update(uploads).set({ bookingId }).where(eq(uploads.id, row.id));
  return row.id;
}

export async function bookingCheckInDownload(bookingId: string) {
  const [row] = await db.select({ id: uploads.id }).from(uploads).where(eq(uploads.bookingId, bookingId));
  if (!row) throw new ORPCError("NOT_FOUND", { message: "There is no previous check-in report on this enquiry." });
  return { url: await presignGet(finalKey(row.id), 60, true) };
}

export async function removeStagedCheckIn(id: string) {
  // Delete the bulky duplicate promptly. The scheduled pass runs after the signed PUT has expired.
  await deletePrivateObject(stageKey(id)).catch(() => {});
}

export async function purgeBookingCheckIns(at: Date) {
  const rows = await db.select({ id: uploads.id, bookingId: uploads.bookingId })
    .from(uploads).where(and(lt(uploads.expiresAt, new Date(+at - graceMs)),
      or(isNull(uploads.bookingId), isNull(uploads.stagingCleanedAt)))).limit(30);
  for (const row of rows) {
    try {
      await deletePrivateObject(stageKey(row.id));
      if (row.bookingId) {
        await db.update(uploads).set({ stagingCleanedAt: at }).where(eq(uploads.id, row.id));
      } else {
        await deletePrivateObject(finalKey(row.id));
        await db.delete(uploads).where(and(eq(uploads.id, row.id), isNull(uploads.bookingId)));
      }
    } catch {
      console.warn("[booking retention] previous check-in file cleanup will retry");
    }
  }
}
