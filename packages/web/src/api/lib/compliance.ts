/** Pure rules for the landlord compliance vault (no I/O, so they are easy to test). */

export const CERT_KINDS = {
  gas_safety: { label: "Gas Safety Certificate (CP12)", validityMonths: 12 },
  eicr: { label: "Electrical Installation Condition Report (EICR)", validityMonths: 60 },
  epc: { label: "Energy Performance Certificate (EPC)", validityMonths: 120 },
  smoke_co: { label: "Smoke and CO alarm check", validityMonths: 12 },
  legionella: { label: "Legionella risk assessment", validityMonths: 24 },
  pat: { label: "PAT test (portable appliances)", validityMonths: 12 },
  hmo_licence: { label: "HMO / selective licence", validityMonths: 60 },
  insurance: { label: "Landlord insurance", validityMonths: 12 },
  deposit: { label: "Deposit protection certificate", validityMonths: null },
  tenancy: { label: "Signed tenancy agreement", validityMonths: null },
  other: { label: "Other document", validityMonths: null },
} as const;
export type CertKind = keyof typeof CERT_KINDS;
export const CERT_KIND_KEYS = Object.keys(CERT_KINDS) as [CertKind, ...CertKind[]];

/** Reminder points, in days before expiry. 0 = the day it expires; negative = overdue. */
export const REMINDER_LEADS = [60, 30, 14, 7, 0, -7] as const;

export type ExpiryStatus = "valid" | "due_soon" | "expired" | "no_expiry";

const DAY = 86_400_000;

/** Whole days from `today` to a YYYY-MM-DD date (negative once it has passed). Uses UTC dates. */
export function daysUntil(expiry: string, today: Date = new Date()): number {
  const [y, m, d] = expiry.split("-").map(Number);
  const e = Date.UTC(y, m - 1, d);
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((e - t) / DAY);
}

export function expiryStatus(expiry: string | null, today: Date = new Date(), soonDays = 60): ExpiryStatus {
  if (!expiry) return "no_expiry";
  const n = daysUntil(expiry, today);
  return n < 0 ? "expired" : n <= soonDays ? "due_soon" : "valid";
}

/** Suggested expiry for an issue date, or null if that kind does not expire. Clamps 31 Jan + 1 month etc. */
export function suggestExpiry(kind: CertKind, issue: string): string | null {
  const months = CERT_KINDS[kind].validityMonths;
  if (!months) return null;
  const [y, m, d] = issue.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/**
 * Which reminder (if any) is due today for a document expiring on `expiry`.
 * The most advanced lead already reached is returned, so a job that missed a few days still sends one email.
 */
export function dueReminder(expiry: string, today: Date = new Date()): number | null {
  const n = daysUntil(expiry, today);
  const reached = REMINDER_LEADS.filter((lead) => n <= lead);
  return reached.length ? Math.min(...reached) : null;
}

export function reminderSubject(title: string, address: string, days: number) {
  if (days > 0) return `${title} at ${address} expires in ${days} days`;
  if (days === 0) return `${title} at ${address} expires today`;
  return `${title} at ${address} has expired`;
}

/**
 * Who may see, upload and share the certificates of a property: its owner (clerk or landlord),
 * the agency it is managed for, and administrators. Every account type uses this one rule.
 */
export function canManageProperty(
  property: { userId: string; agencyUserId: string | null },
  who: { id: string; role?: string | null },
) {
  return who.role === "admin" || property.userId === who.id || (who.role === "agency" && property.agencyUserId === who.id);
}
