import { useState } from "react";
import { Link } from "wouter";
import { ClipboardCheck } from "lucide-react";
import { Button } from "./ui/button";
import { Card } from "./ui/field";
import { reviewGuruReport } from "../lib/guru";

type Props = Parameters<typeof reviewGuruReport>[0] & { reportId: string; unsaved: boolean };
export function GuruReview({ reportId, unsaved, ...data }: Props) {
  const [open, setOpen] = useState(false);
  const findings = reviewGuruReport(data);
  const names = new Map(data.rooms.map(room => [room.id, room.name]));
  return <Card className="p-4">
    <div className="flex items-center gap-2 text-brand-800">
      <ClipboardCheck className="size-5" />
      <h2 className="text-[15px] font-semibold">Guru Report Review</h2>
    </div>
    <p className="mt-2 text-xs text-ink-700">Check your saved inventory for missing ratings, notes and linked evidence before signing.</p>
    <Button type="button" variant="outline" className="mt-3 w-full" aria-expanded={open}
      disabled={unsaved} onClick={() => setOpen(!open)}>{open ? "Hide review" : "Review saved report"}</Button>
    {unsaved && <p className="mt-2 text-xs text-ink-700">Save your edits before reviewing.</p>}
    {open && !unsaved && <div className="mt-3 space-y-2" aria-live="polite">
      {findings.length === 0 ? <p className="rounded-lg bg-brand-50 p-2 text-sm">No issues found by these checks. Manual review is still required.</p> :
        <ul className="space-y-2">{findings.map((f, i) => <li key={i} className="rounded-lg border border-ink-200 p-2 text-xs">
          {f.roomId && <Link href={`/reports/${reportId}/rooms/${f.roomId}`} className="block font-semibold text-brand-800 underline">{names.get(f.roomId)}</Link>}
          <span>{f.label} ({f.count})</span>
        </li>)}</ul>}
      <p className="text-[11px] text-ink-500">Advisory only. Not a compliance, safety or liability assessment. Photos are not analysed; pending uploads and unsaved changes are not included.</p>
    </div>}
  </Card>;
}
