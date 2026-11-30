import { useState } from "react";
import { GitCompare } from "lucide-react";
import { Button } from "./ui/button";
import { appendGuruNote, compareGuruRatings, guruComparisonNote, type GuruRatings } from "../lib/guru";

type Props = { previous: GuruRatings; current: GuruRatings; notes: string | null; onApply: (notes: string) => void };
export function GuruCompare({ previous, current, notes, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const differences = compareGuruRatings(previous, current);
  const suggestion = guruComparisonNote(differences);
  const combined = appendGuruNote(notes, suggestion);
  return <div className="rounded-xl border border-brand-200 bg-brand-50 p-3">
    <Button type="button" size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
      <GitCompare className="size-4" /> Guru Compare
      {differences.length > 0 && <span className="rounded-full bg-brand-800 px-1.5 text-xs text-white">{differences.length}</span>}
    </Button>
    {open && <div className="mt-3 space-y-2 text-sm">
      {differences.length ? <>
        <div className="rounded-lg bg-white p-3">
          <div className="grid grid-cols-3 gap-2 text-xs font-semibold text-ink-700"><span>Rating</span><span>Check-in</span><span>Check-out</span></div>
          {differences.map(d => <div key={d.label} className="mt-2 grid grid-cols-3 gap-2 text-xs"><span>{d.label}</span><span>{d.before}</span><span>{d.after}</span></div>)}
          <p className="mt-3 border-t border-ink-100 pt-2">{suggestion}</p>
        </div>
        <Button type="button" size="sm" disabled={combined === (notes ?? "") || combined.length > 4000}
          onClick={() => { onApply(combined); setOpen(false); }}>Add comparison to notes</Button>
        {combined.length > 4000 && <p className="text-xs">Shorten existing notes before adding this comparison.</p>}
      </> : <p>No comparable rating differences found. Missing and N/A ratings are excluded; this does not establish that the item is unchanged.</p>}
      <p className="text-xs text-ink-700">Based only on recorded ratings. Verify evidence yourself; Guru does not establish damage, fair wear and tear or tenant liability.</p>
    </div>}
  </div>;
}
