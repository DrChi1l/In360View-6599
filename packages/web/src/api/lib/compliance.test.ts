import { expect, test } from "bun:test";
import { canManageProperty, daysUntil, dueReminder, expiryStatus, suggestExpiry } from "./compliance";

const today = new Date("2026-11-25T10:00:00Z");

test("daysUntil and status", () => {
  expect(daysUntil("2026-11-25", today)).toBe(0);
  expect(daysUntil("2026-12-25", today)).toBe(30);
  expect(daysUntil("2026-11-20", today)).toBe(-5);
  expect(expiryStatus("2026-11-20", today)).toBe("expired");
  expect(expiryStatus("2027-01-01", today)).toBe("due_soon");
  expect(expiryStatus("2028-01-01", today)).toBe("valid");
  expect(expiryStatus(null, today)).toBe("no_expiry");
});

test("suggested expiry clamps month ends", () => {
  expect(suggestExpiry("gas_safety", "2026-01-31")).toBe("2027-01-31");
  expect(suggestExpiry("legionella", "2026-02-28")).toBe("2028-02-28");
  expect(suggestExpiry("gas_safety", "2024-02-29")).toBe("2025-02-28");
  expect(suggestExpiry("tenancy", "2026-01-01")).toBeNull();
});

test("most advanced reminder reached", () => {
  expect(dueReminder("2027-06-01", today)).toBeNull();
  expect(dueReminder("2026-12-20", today)).toBe(30); // 25 days left: past the 30-day mark
  expect(dueReminder("2026-11-30", today)).toBe(7);
  expect(dueReminder("2026-11-25", today)).toBe(0);
  expect(dueReminder("2026-11-10", today)).toBe(-7);
});

test("every account type reaches only its own or managed properties", () => {
  const p = { userId: "owner", agencyUserId: "agency1" };
  expect(canManageProperty(p, { id: "owner", role: "landlord" })).toBe(true);
  expect(canManageProperty(p, { id: "owner", role: "clerk" })).toBe(true);
  expect(canManageProperty(p, { id: "agency1", role: "agency" })).toBe(true);
  expect(canManageProperty(p, { id: "agency2", role: "agency" })).toBe(false);
  expect(canManageProperty(p, { id: "agency1", role: "landlord" })).toBe(false);
  expect(canManageProperty(p, { id: "x", role: "admin" })).toBe(true);
  expect(canManageProperty(p, { id: "x", role: "clerk" })).toBe(false);
});
