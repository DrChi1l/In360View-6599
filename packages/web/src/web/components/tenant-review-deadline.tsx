import { useEffect, useState } from "react";

type DeadlineStatus = "none" | "open" | "submitted" | "deadline_passed";

export function TenantReviewDeadline({
  dueAt,
  status,
  finalisedAt,
}: {
  dueAt: string | Date | null;
  status: DeadlineStatus;
  finalisedAt?: string | Date | null;
}) {
  const dueMs = dueAt ? new Date(dueAt).getTime() : NaN;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (status !== "open" || !Number.isFinite(dueMs)) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [status, dueMs]);
  if (status === "none" || status === "submitted" || (status === "open" && !Number.isFinite(dueMs))) return null;
  if (status === "deadline_passed") {
    return <div className="rounded-lg border border-ink-200 p-3 text-sm">
      <p className="font-semibold">No tenant response by the deadline</p>
      {finalisedAt && <p className="mt-1 text-xs text-ink-600">Final report ready without a tenant signature.</p>}
    </div>;
  }
  const minutes = Math.max(0, Math.ceil((dueMs - now) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainder = minutes % 60;
  const remaining = [days > 0 && `${days}d`, (days > 0 || hours > 0) && `${hours}h`, `${remainder}m`].filter(Boolean).join(" ");
  return <div className="rounded-lg border border-ink-200 p-3 text-sm">
    <p className="font-semibold">Tenant review deadline</p>
    <p className="mt-1 font-medium tabular-nums">{minutes > 0 ? `${remaining} remaining` : "Deadline reached; checking for a response…"}</p>
    <time className="mt-1 block text-xs text-ink-600" dateTime={new Date(dueMs).toISOString()}>
      {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(dueMs)} (local time)
    </time>
  </div>;
}
