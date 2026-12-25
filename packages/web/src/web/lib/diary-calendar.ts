import { dateTimeInZone, slotInstants } from "../../api/lib/diary-time";

const DAY = 86_400_000;
const ZONE = "Europe/London";
export const diaryToday = (now = new Date()) => dateTimeInZone(now, ZONE).date;

export type DiaryStatus = "scheduled" | "pending" | "completed";
export type DiaryEntry = {
  key: string;
  date: string;
  time: string;
  label: string;
  detail: string;
  status: DiaryStatus;
  href: string;
  bookingId?: string;
  bookingTab?: "new" | "confirmed" | "done";
};

export function isDiaryDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const instant = new Date(date + "T00:00:00Z");
  return Number.isFinite(+instant) && instant.toISOString().slice(0, 10) === date;
}

const dateKey = (at: number) => new Date(at).toISOString().slice(0, 10);
const civil = (date: string) => Date.parse(date + "T00:00:00Z");

export function diaryMonth(date: string) {
  const firstOfMonth = civil(date.slice(0, 7) + "-01");
  const month = new Date(firstOfMonth);
  const lastOfMonth = Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0);
  const first = firstOfMonth - ((month.getUTCDay() + 6) % 7) * DAY;
  const end = lastOfMonth + (7 - ((new Date(lastOfMonth).getUTCDay() + 6) % 7)) * DAY;
  const days = Array.from({ length: (end - first) / DAY }, (_, i) => dateKey(first + i * DAY));
  return {
    title: month.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }),
    month: date.slice(0, 7), days,
    range: { from: slotInstants(dateKey(first), "00:00", ZONE)[0]!, to: slotInstants(dateKey(end), "00:00", ZONE)[0]! },
  };
}

export function shiftDiaryMonth(date: string, delta: number) {
  const d = new Date(civil(date));
  return dateKey(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + delta, 1));
}

export function formatDiaryDate(date: string) {
  return new Date(civil(date)).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function diaryInstant(at: number | Date | string) {
  const d = new Date(at instanceof Date ? +at : at);
  return Number.isFinite(+d) ? dateTimeInZone(d, ZONE) : null;
}

export function groupDiaryEntries(entries: DiaryEntry[]) {
  const byDate = new Map<string, DiaryEntry[]>();
  for (const entry of entries) {
    if (!isDiaryDate(entry.date)) continue;
    const list = byDate.get(entry.date) ?? [];
    list.push(entry);
    byDate.set(entry.date, list);
  }
  for (const list of byDate.values()) list.sort((a, b) => a.time.localeCompare(b.time) || a.key.localeCompare(b.key));
  return byDate;
}
