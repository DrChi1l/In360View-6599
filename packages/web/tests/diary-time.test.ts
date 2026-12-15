import { expect, test } from "bun:test";
import { bookingTimeZone, dateTimeInZone, OFFICE_GAP, PERSONAL_GAP, slotInstants, slotsConflict, ukEnquiryTimesFor, ukEnquiryWindow, validateUkEnquirySlot } from "../src/api/lib/diary-time";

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

test("UK enquiry cutoff follows local time in winter and summer", () => {
  for (const [date, before, at, next] of [
    ["2027-01-12", "2027-01-12T14:59:00Z", "2027-01-12T15:00:00Z", "2027-01-13"],
    ["2027-07-12", "2027-07-12T13:59:00Z", "2027-07-12T14:00:00Z", "2027-07-13"],
  ]) {
    expect(ukEnquiryWindow(new Date(before)).minimumDate).toBe(date);
    expect(ukEnquiryTimesFor(date, new Date(before))).toEqual(["15:00","15:30","16:00","16:30","17:00","17:30","18:00"]);
    expect(validateUkEnquirySlot(date, "14:30", new Date(before))).toMatch(/future/);
    expect(ukEnquiryWindow(new Date(at)).minimumDate).toBe(next);
    expect(ukEnquiryTimesFor(date, new Date(at))).toEqual([]);
    expect(validateUkEnquirySlot(date, "18:00", new Date(at))).toMatch(/15:00/);
    expect(validateUkEnquirySlot(next, "18:00", new Date(at))).toBeNull();
    expect(validateUkEnquirySlot(next, "18:30", new Date(at))).toMatch(/18:00/);
  }
});

test("UK enquiry bounds survive BST midnight, calendar rollover and invalid slots", () => {
  const now = new Date("2027-07-31T23:30:00Z"); // 00:30 on 1 August in the UK
  expect(ukEnquiryWindow(now).minimumDate).toBe("2027-08-01");
  expect(validateUkEnquirySlot("2027-07-31", "18:00", now)).toMatch(/future/);
  expect(validateUkEnquirySlot("2027-08-01", "09:00", now)).toBeNull();
  expect(validateUkEnquirySlot("2027-08-01", "08:30", now)).toMatch(/09:00/);
  expect(validateUkEnquirySlot("2027-08-32", "10:00", now)).toMatch(/valid date/);
  const exactly = new Date("2027-07-31T08:00:00Z"); // 09:00 UK
  expect(ukEnquiryTimesFor("2027-07-31", exactly)[0]).toBe("09:30");
});
