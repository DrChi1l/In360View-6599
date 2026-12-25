import { expect, test } from "bun:test";
import { diaryInstant, diaryMonth, diaryToday, groupDiaryEntries, isDiaryDate, shiftDiaryMonth, type DiaryEntry } from "../src/web/lib/diary-calendar";

test("month begins on Monday, shows a full final week, and crosses year boundaries", () => {
  const december = diaryMonth("2026-12-25");
  expect(december.days[0]).toBe("2026-11-30");
  expect(december.days.at(-1)).toBe("2027-01-03");
  expect(december.days).toHaveLength(35);
  expect(shiftDiaryMonth("2026-12-25", 1)).toBe("2027-01-01");
  expect(shiftDiaryMonth("2027-01-31", -1)).toBe("2026-12-01");
  expect(diaryMonth("2027-05-11").days).toHaveLength(42);
  expect(diaryMonth("2027-02-18").days).toHaveLength(28);
  expect(isDiaryDate("2027-02-29")).toBe(false);
  expect(isDiaryDate("2028-02-29")).toBe(true);
});

test("ranges use the actual UK midnight at each boundary, including DST", () => {
  const march = diaryMonth("2027-03-28");
  expect(march.range.from).toBe(Date.parse("2027-03-01T00:00:00Z"));
  expect(march.range.to).toBe(Date.parse("2027-04-04T23:00:00Z"));
  expect(diaryInstant(Date.parse("2027-07-12T23:15:00Z"))).toEqual({ date: "2027-07-13", time: "00:15" });
  expect(diaryToday(new Date("2027-07-31T23:30:00Z"))).toBe("2027-08-01");
});

test("entries sort by local clock and preserve distinct sources without deduplication guesses", () => {
  const base = { date: "2026-12-19", label: "Example property", detail: "Example", href: "/bookings" };
  const entries: DiaryEntry[] = [
    { ...base, key: "visit-1", time: "12:00", status: "completed" },
    { ...base, key: "appointment-1", time: "09:00", status: "scheduled" },
    { ...base, key: "pending-1", time: "09:00", status: "pending" },
    { ...base, key: "invalid", date: "2026-12-32", time: "09:00", status: "pending" },
  ];
  const days = groupDiaryEntries(entries);
  expect(days.get("2026-12-19")?.map(e => e.key)).toEqual(["appointment-1", "pending-1", "visit-1"]);
  expect(days.size).toBe(1);
});
