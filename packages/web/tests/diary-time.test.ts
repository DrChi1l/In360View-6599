import { expect, test } from "bun:test";
import { bookingTimeZone, dateTimeInZone, OFFICE_GAP, PERSONAL_GAP, slotInstants, slotsConflict } from "../src/api/lib/diary-time";

test("website clock times use the property's time zone, including British Summer Time", () => {
  expect(slotInstants("2027-07-12", "9:00", bookingTimeZone("GB"))).toEqual([Date.parse("2027-07-12T08:00:00Z")]);
  expect(slotInstants("2027-07-12", "09:00", bookingTimeZone("ES"))).toEqual([Date.parse("2027-07-12T07:00:00Z")]);
  expect(slotInstants("2027-01-12", "09:00", bookingTimeZone())).toEqual([Date.parse("2027-01-12T09:00:00Z")]);
});

test("invalid dates and nonexistent clock times are rejected; repeated times are identifiable", () => {
  expect(slotInstants("2027-02-30", "10:00", "Europe/London")).toEqual([]);
  expect(slotInstants("2027-01-22", "27:20", "Europe/London")).toEqual([]);
  expect(slotInstants("2027-03-28", "01:30", "Europe/London")).toEqual([]);
  expect(slotInstants("2027-10-31", "01:30", "Europe/London")).toHaveLength(2);
  expect(dateTimeInZone(new Date("2027-07-12T23:00:00Z"), "Europe/London")).toEqual({ date: "2027-07-13", time: "00:00" });
});

test("office guards neighbouring visits on either side but allows exactly three hours", () => {
  const start = Date.parse("2027-07-12T08:00:00Z");
  expect(slotsConflict(start, start, OFFICE_GAP)).toBe(true);
  expect(slotsConflict(start, start - OFFICE_GAP + 60_000, OFFICE_GAP)).toBe(true);
  expect(slotsConflict(start, start + OFFICE_GAP - 60_000, OFFICE_GAP)).toBe(true);
  expect(slotsConflict(start, start + OFFICE_GAP, OFFICE_GAP)).toBe(false);
  expect(slotsConflict(start, start - OFFICE_GAP, OFFICE_GAP)).toBe(false);
  expect(slotsConflict(start, start + 20_000, PERSONAL_GAP)).toBe(true);
  expect(slotsConflict(start, start + 60_000, PERSONAL_GAP)).toBe(false);
});
