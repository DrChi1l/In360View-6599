import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "./ui/button";
import { appendGuruNote, guruNote, OBSERVATIONS } from "../lib/guru";

type Props = {
  condition: string | null;
  cleanliness: string | null;
  notes: string | null;
  onApply: (notes: string) => void;
};

export function GuruReport({ condition, cleanliness, notes, onApply }: Props) {
  const [observed, setObserved] = useState<string[]>([]);
  const [show, setShow] = useState(false);
  const suggestion = guruNote(condition, cleanliness, observed);
  const combined = appendGuruNote(notes, suggestion);
  return (
    <div className="rounded-xl border border-brand-200 bg-brand-50 p-3">
      <Button type="button" variant="outline" size="sm" aria-expanded={show} onClick={() => setShow(!show)}>
        <Sparkles className="size-4" /> Guru Smart Fill
      </Button>
      {show && <div className="mt-3 flex flex-col gap-3">
        <p className="text-[12px] text-ink-700">Select only defects you have personally observed. Guru uses your selections, not photo analysis.</p>
        <div className="flex flex-wrap gap-2">
          {OBSERVATIONS.map((label) => <button key={label} type="button" aria-pressed={observed.includes(label)}
            onClick={() => setObserved((prev) => prev.includes(label) ? prev.filter((v) => v !== label) : [...prev, label])}
            className={`rounded-full border px-3 py-1.5 text-xs ${observed.includes(label) ? "border-brand-800 bg-brand-800 text-white" : "border-ink-200 bg-white text-ink-700"}`}>
            {label}
          </button>)}
        </div>
        <div className="rounded-lg bg-white p-3 text-sm text-ink-900" aria-live="polite">
          {suggestion || "Select a condition, cleanliness rating or observed defect to create a suggestion."}
        </div>
        <Button type="button" size="sm" disabled={!suggestion || combined === (notes ?? "")}
          onClick={() => { onApply(combined); setObserved([]); setShow(false); }}>
          Add to notes
        </Button>
        <p className="text-[11px] text-ink-500">Review before saving. Existing notes are preserved. No information is sent to an AI provider.</p>
      </div>}
    </div>
  );
}
