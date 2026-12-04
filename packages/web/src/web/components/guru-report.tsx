import { useState } from "react";
import {useQuery} from "@tanstack/react-query";
import {useMe} from "../queries/account";
import {client} from "../lib/api";
import { Sparkles } from "lucide-react";
import { Button } from "./ui/button";
import { appendGuruNote, guruNote, observationsForItem, tidyGuruNote } from "../lib/guru";

type Props = {
  itemName: string;
  condition: string | null;
  cleanliness: string | null;
  notes: string | null;
  onApply: (notes: string) => void;
};

export function GuruReport({ itemName, condition, cleanliness, notes, onApply }: Props) {
  const [observed, setObserved] = useState<string[]>([]);
  const [show, setShow] = useState(false);
  const me=useMe();
  const library=useQuery({queryKey:["guru-approved-wording",me.data?.id,itemName],queryFn:()=>client.guruTraining.approvedWording({item:itemName}),enabled:show&&me.data?.role==="admin"&&!!itemName.trim()});
  const options = observationsForItem(itemName);
  const suggestion = guruNote(condition, cleanliness, observed.filter(value => options.includes(value)));
  const combined = appendGuruNote(notes, suggestion);
  const tidied = tidyGuruNote(notes ?? "");
  const [showTidy, setShowTidy] = useState(false);
  return (
    <div className="rounded-xl border border-brand-200 bg-brand-50 p-3">
      <Button type="button" variant="outline" size="sm" aria-expanded={show} onClick={() => setShow(!show)}>
        <Sparkles className="size-4" /> Guru Smart Fill
      </Button>
      <Button type="button" variant="outline" size="sm" className="ml-2" aria-expanded={showTidy}
        disabled={!notes?.trim()} onClick={() => setShowTidy(!showTidy)}>Tidy wording</Button>
      {showTidy && <div className="mt-3 space-y-2">
        <p className="text-xs text-ink-700">Formatting only. Guru keeps the original words, numbers and punctuation.</p>
        <div className="whitespace-pre-wrap rounded-lg bg-white p-3 text-sm">{tidied || "No notes entered."}</div>
        <Button type="button" size="sm" disabled={tidied === (notes ?? "")}
          onClick={() => { onApply(tidied); setShowTidy(false); }}>Apply formatting</Button>
      </div>}
      {show && <div className="mt-3 flex flex-col gap-3">
        <p className="text-[12px] text-ink-700">Select only defects you have personally observed. Guru uses your selections, not photo analysis.</p>
        <div className="flex flex-wrap gap-2">
          {options.map((label) => <button key={label} type="button" aria-pressed={observed.includes(label)}
            onClick={() => setObserved((prev) => prev.includes(label) ? prev.filter((v) => v !== label) : [...prev, label])}
            className={`rounded-full border px-3 py-1.5 text-xs ${observed.includes(label) ? "border-brand-800 bg-brand-800 text-white" : "border-ink-200 bg-white text-ink-700"}`}>
            {label}
          </button>)}
        </div>
        {!!library.data?.length&&<details className="rounded-lg bg-white p-3"><summary className="cursor-pointer text-sm font-medium">Your approved wording examples</summary><p className="mt-2 text-xs text-ink-700">Reference only. Adapt to the current item; do not copy observations that you have not verified.</p>{library.data.map((v,i)=><p key={i} className="mt-2 border-t border-ink-100 pt-2 text-sm">{v}</p>)}</details>}
        <div className="rounded-lg bg-white p-3 text-sm text-ink-900" aria-live="polite">
          {suggestion || "Select a condition, cleanliness rating or observed defect to create a suggestion."}
        </div>
        <Button type="button" size="sm" disabled={!suggestion || combined === (notes ?? "") || combined.length > 4000}
          onClick={() => { onApply(combined); setObserved([]); setShow(false); }}>
          Add to notes
        </Button>
        {combined.length > 4000 && <p className="text-xs text-ink-700">Adding this would exceed the 4,000-character limit. Shorten your notes first.</p>}
        <p className="text-[11px] text-ink-500">Review before saving. Existing notes are preserved. No information is sent to an AI provider.</p>
      </div>}
    </div>
  );
}
