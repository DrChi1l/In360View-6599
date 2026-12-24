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
  const [search,setSearch]=useState("");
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
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs"><strong>Observations · A–Z</strong><span>{options.filter(v=>observed.includes(v)).length} selected</span></div>
          <input aria-label="Search observations" placeholder="Find an observation" className="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm" value={search} onChange={e=>setSearch(e.target.value)}/>
          <div className="grid grid-cols-2 gap-x-3 border-t border-ink-200">
            {options.filter(v=>v.toLowerCase().includes(search.trim().toLowerCase())).map(label=><label key={label} className="flex min-h-11 cursor-pointer items-center gap-2 border-b border-ink-200 px-1 py-2 text-xs">
              <input type="checkbox" checked={observed.includes(label)} onChange={()=>setObserved(prev=>prev.includes(label)?prev.filter(v=>v!==label):[...prev,label])} className="size-4 shrink-0 accent-brand-800"/>
              <span>{label}</span></label>)}
          </div>
          {!options.some(v=>v.toLowerCase().includes(search.trim().toLowerCase()))&&<p className="text-xs text-ink-600">No matching observations.</p>}
          {observed.some(v=>options.includes(v))&&<Button type="button" variant="ghost" size="sm" onClick={()=>setObserved(prev=>prev.filter(v=>!options.includes(v)))}>Clear selection</Button>}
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
