import { eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "../database";
import * as schema from "../database/schema";
import { dueReminder, reminderSubject } from "./compliance";
import { emailConfigured, sendEmail } from "./email";

/**
 * The daily reminder job. For every document with an expiry date it finds the reminder point
 * reached (60/30/14/7/0 days before, 7 days after), skips ones already logged, and emails the
 * owner, the landlord on the property and the managing agency. Safe to run more than once a day.
 */
export async function runComplianceReminders(today: Date = new Date()) {
  const rows = await db
    .select({ doc: schema.complianceDocuments, property: schema.properties, owner: schema.profiles })
    .from(schema.complianceDocuments)
    .innerJoin(schema.properties, eq(schema.properties.id, schema.complianceDocuments.propertyId))
    // profiles.id is a uuid, user_id is text: Postgres will not compare them without the cast.
    .leftJoin(schema.profiles, sql`${schema.profiles.id}::text = ${schema.complianceDocuments.userId}`)
    .where(isNotNull(schema.complianceDocuments.expiryDate));
  const agencyIds = [...new Set(rows.map((r) => r.property.agencyUserId).filter((id): id is string => /^[0-9a-f-]{36}$/i.test(id ?? "")))];
  const agencies = agencyIds.length ? await db.select().from(schema.profiles).where(inArray(schema.profiles.id, agencyIds)) : [];

  const logged = await db.select().from(schema.complianceReminderLog);
  const done = new Set(logged.map((l) => `${l.documentId}|${l.expiryDate}|${l.leadDays}`));
  const result = { checked: rows.length, sent: 0, skipped: 0, failed: 0 };
  if (!emailConfigured()) return { ...result, error: "Email is not configured (RESEND_API_KEY)." };

  for (const { doc, property, owner } of rows) {
    const expiry = doc.expiryDate!;
    const lead = dueReminder(expiry, today);
    if (lead === null || done.has(`${doc.id}|${expiry}|${lead}`)) {
      result.skipped++;
      continue;
    }
    const address = `${property.addressLine1}, ${property.postcode}`;
    const to = [...new Set([owner?.email, property.landlordEmail, agencies.find((a) => a.id === property.agencyUserId)?.email].map((e) => e?.trim()).filter(Boolean) as string[])];
    if (!to.length) continue;
    const subject = reminderSubject(doc.title, address, lead);
    const text =
      `${subject}.\n\nDocument: ${doc.title}\nProperty: ${address}\nExpiry date: ${expiry}\n\n` +
      (lead > 0
        ? "Book a renewal now so the property is never without a valid certificate."
        : "Renew it as soon as possible: landlords have legal duties to keep these certificates valid.") +
      "\n\nOpen your compliance vault to upload the new certificate: the reminders stop once a new expiry date is saved.";
    try {
      await sendEmail({ to, subject, text });
      await db.insert(schema.complianceReminderLog).values({ documentId: doc.id, expiryDate: expiry, leadDays: lead }).onConflictDoNothing();
      result.sent++;
    } catch (e) {
      console.error("compliance reminder failed", doc.id, e);
      result.failed++;
    }
  }
  return result;
}
