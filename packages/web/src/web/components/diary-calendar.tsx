import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { Card } from "./ui/field";
import { ErrorNote, Loading } from "./empty-state";
import { diaryMonth, diaryToday, formatDiaryDate, groupDiaryEntries, shiftDiaryMonth, type DiaryEntry, type DiaryStatus } from "../lib/diary-calendar";

const statuses: { key: DiaryStatus; label: string; tone: string; dot: string }[] = [
  { key: "scheduled", label: "Scheduled", tone: "bg-ok-soft text-ok border-ok/25", dot: "bg-ok" },
  { key: "pending", label: "Pending enquiry", tone: "bg-warn-soft text-warn border-warn/25", dot: "bg-warn" },
  { key: "completed", label: "Completed", tone: "bg-brand-100 text-brand-800 border-brand-100", dot: "bg-brand-800" },
];
const styleFor = (status: DiaryStatus) => statuses.find(s => s.key === status)!;
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function DiaryCalendar({ selected, onSelect, entries, loading, error, notice, onBooking }: {
  selected: string;
  onSelect: (date: string) => void;
  entries: DiaryEntry[];
  loading: boolean;
  error?: unknown;
  notice?: string;
  onBooking?: (entry: DiaryEntry) => void;
}) {
  const month = diaryMonth(selected);
  const today = diaryToday();
  const grouped = groupDiaryEntries(entries);
  const daily = grouped.get(selected) ?? [];
  const inMonth = entries.filter(e => e.date.startsWith(month.month + "-"));
  return <Card className="mb-5 overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-4 py-3 sm:px-5">
      <div className="flex items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-brand-100 text-brand-800"><CalendarDays className="size-5" /></div>
        <div><h2 className="text-[17px] font-semibold text-ink-900">Inspection calendar</h2><p className="text-xs text-ink-500">Select a date to see its appointments and enquiries</p></div>
      </div>
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={() => onSelect(shiftDiaryMonth(selected, -1))} aria-label="Previous month" className="grid size-10 place-items-center rounded-lg border border-ink-200 hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500"><ChevronLeft className="size-5" /></button>
        <span aria-live="polite" className="min-w-[126px] text-center text-sm font-semibold text-ink-900">{month.title}</span>
        <button type="button" onClick={() => onSelect(shiftDiaryMonth(selected, 1))} aria-label="Next month" className="grid size-10 place-items-center rounded-lg border border-ink-200 hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500"><ChevronRight className="size-5" /></button>
        <button type="button" onClick={() => onSelect(diaryToday())} className="ml-1 h-10 rounded-lg border border-ink-200 px-3 text-sm font-medium text-brand-800 hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500">Today</button>
      </div>
    </div>
    <div className="flex flex-wrap gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
      {statuses.map(s => <div key={s.key} className="flex items-center gap-1.5 text-xs text-ink-700"><span className={cn("size-2.5 rounded-full", s.dot)} />{s.label}<strong className="font-semibold tabular-nums text-ink-900">{loading || error ? "" : inMonth.filter(e => e.status === s.key).length}</strong></div>)}
      <span className="text-xs text-ink-500">Pending enquiries do not reserve a time.</span>
    </div>
    <ErrorNote error={error} className="mx-4 mb-3 sm:mx-5" />
    {notice && <p className="mx-4 mb-3 text-xs text-warn sm:mx-5">{notice}</p>}
    <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(245px,0.42fr)]">
      <div className="min-w-0 border-t border-ink-100 p-2 sm:p-4">
        <div className="grid grid-cols-7 gap-1" aria-label={month.title + " calendar"}>
          {weekdays.map(d => <div key={d} className="pb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-500">{d}</div>)}
          {month.days.map(date => {
            const events = grouped.get(date) ?? [];
            const active = date === selected;
            const counts = statuses.map(s => ({ ...s, count: events.filter(e => e.status === s.key).length }));
            return <button key={date} type="button" aria-pressed={active} aria-current={date === today ? "date" : undefined}
              aria-label={formatDiaryDate(date) + (date === today ? ", today" : "") + (loading || error ? ", appointments loading or unavailable" : counts.map(s => ", " + s.count + " " + s.label.toLowerCase()).join(""))}
              onClick={() => onSelect(date)}
              className={cn("relative flex min-h-[53px] min-w-0 flex-col items-start gap-1 rounded-lg border p-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 sm:min-h-[78px] sm:p-1.5 xl:min-h-[87px]",
                active ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : date.startsWith(month.month + "-") ? "border-ink-100 bg-white hover:bg-brand-50" : "border-ink-100 bg-canvas text-ink-500 hover:bg-brand-50")}>
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-md text-xs font-semibold", date === today ? "bg-brand-800 text-white" : active ? "text-brand-800" : date.startsWith(month.month + "-") ? "text-ink-700" : "text-ink-500")}>{Number(date.slice(-2))}</span>
              <span className="flex max-w-full flex-wrap gap-0.5 sm:gap-1">
                {counts.filter(s => s.count > 0).map(s => <span key={s.key} className={cn("inline-flex items-center gap-0.5 rounded-sm border px-1 text-[10px] leading-4 font-semibold tabular-nums", s.tone)}><span className={cn("size-1.5 shrink-0 rounded-full", s.dot)} />{s.count}</span>)}
              </span>
              {events.length > 0 && <span className="hidden w-full truncate text-[10px] text-ink-700 xl:block" title={events[0].label}>{events[0].time} {events[0].label}</span>}
              {events.length > 1 && <span className="hidden text-[10px] text-ink-500 xl:block">+{events.length - 1} more</span>}
            </button>;
          })}
        </div>
      </div>
      <section className="min-w-0 border-t border-ink-100 bg-canvas p-4 lg:border-l" aria-label="Daily agenda">
        <p className="text-[11px] font-semibold tracking-wider text-brand-800 uppercase">Daily agenda</p>
        <h3 className="mt-1 text-base font-semibold text-ink-900">{formatDiaryDate(selected)}</h3>
        <p className="mb-3 mt-1 text-xs text-ink-500">UK time for scheduled appointments · Request times as recorded</p>
        {loading ? <Loading /> : daily.length === 0 && !error ? <div className="rounded-lg border border-dashed border-ink-200 bg-white p-3 text-sm text-ink-500">No appointments or enquiries on this day.</div> : daily.length === 0 ? <p className="text-sm text-ink-500">Calendar availability could not be confirmed.</p> :
          <ul className="max-h-[435px] space-y-2 overflow-y-auto pr-1">{daily.map(event => {
            const tone = styleFor(event.status);
            return <li key={event.key} className="rounded-lg border border-ink-100 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-1"><strong className="text-sm tabular-nums text-ink-900">{event.time}</strong><span className={cn("rounded-sm border px-1.5 py-0.5 text-[10px] font-semibold", tone.tone)}>{tone.label}</span></div>
              {event.bookingId && onBooking ? <button type="button" className="mt-1 block w-full break-words text-left text-sm font-semibold text-brand-800 hover:underline" onClick={() => onBooking(event)}>{event.label}</button> :
                event.href.startsWith("#") ? <a className="mt-1 block break-words text-sm font-semibold text-brand-800 hover:underline" href={event.href}>{event.label}</a> :
                  <Link href={event.href} className="mt-1 block break-words text-sm font-semibold text-brand-800 hover:underline">{event.label}</Link>}
              <p className="mt-1 text-xs text-ink-500">{event.detail}</p>
            </li>;
          })}</ul>}
      </section>
    </div>
  </Card>;
}
