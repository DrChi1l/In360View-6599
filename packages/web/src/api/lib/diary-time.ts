const minute = 60_000;
export const OFFICE_GAP = 180 * minute;
export const PERSONAL_GAP = minute;
export const SLOT_CONFLICT = "That time is already occupied. Choose another time.";
export const OFFICE_CONFLICT = "That time is unavailable. Leave at least three hours between In360View inspections.";
export const bookingTimeZone = (country?: string | null) =>
  country === "ES" ? "Europe/Madrid" : country === "RO" ? "Europe/Bucharest" : "Europe/London";

const formatters = new Map<string, Intl.DateTimeFormat>();
export function dateTimeInZone(date: Date, zone: string) {
  let format = formatters.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit",
    });
    formatters.set(zone, format);
  }
  const p = Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [type, value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

// Interpret a website slot in the property's time zone, not the server/device zone.
// Keep both possible instants for legacy bookings in the autumn repeated hour.
export function slotInstants(date: string, time: string, zone: string): number[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time)) return [];
  const normalized = time.padStart(5, "0");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(normalized)) return [];
  const wall = Date.parse(`${date}T${normalized}:00Z`);
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 10) !== date) return [];
  const offsets = new Set<number>();
  for (const hours of [-24, 0, 24]) {
    const probe = wall + hours * 60 * minute;
    const p = dateTimeInZone(new Date(probe), zone);
    offsets.add(Date.parse(`${p.date}T${p.time}:00Z`) - probe);
  }
  return [...offsets].map(offset => wall - offset).filter(candidate => {
    const p = dateTimeInZone(new Date(candidate), zone);
    return p.date === date && p.time === normalized;
  });
}

export function slotsConflict(a: number, b: number, gap: number) {
  return Math.abs(Math.floor(a / minute) - Math.floor(b / minute)) * minute < gap;
}

/** Preferred UK enquiry times are not confirmed diary availability. */
export const UK_ENQUIRY_TIMES = Array.from({ length: 19 }, (_, i) => {
  const m = 9 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

export function ukEnquiryWindow(now: Date) {
  const london = dateTimeInZone(now, "Europe/London");
  const minimumDate = london.time < "15:00" ? london.date :
    new Date(Date.parse(london.date + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10);
  return { ...london, minimumDate };
}

export function ukEnquiryTimesFor(date: string, now: Date) {
  const london = ukEnquiryWindow(now);
  if (date < london.minimumDate) return [];
  if (date > london.date) return UK_ENQUIRY_TIMES;
  return UK_ENQUIRY_TIMES.filter(time => time > london.time);
}

export function validateUkEnquirySlot(date: string, time: string, now: Date): string | null {
  const normalized = time.padStart(5, "0");
  if (!UK_ENQUIRY_TIMES.includes(normalized) || !slotInstants(date, normalized, "Europe/London").length) {
    return "Choose a valid date and a time between 09:00 and 18:00 UK time.";
  }
  const london = ukEnquiryWindow(now);
  if (date === london.date && london.minimumDate > date) {
    return "Same-day enquiries close at 15:00 UK time. Choose tomorrow or a later date.";
  }
  return ukEnquiryTimesFor(date, now).includes(normalized) ? null : "Choose a preferred time in the future.";
}
