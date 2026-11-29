import { useState } from "react";
import { Button } from "./ui/button";
import { Textarea } from "./ui/field";
import { appendGuruNote } from "../lib/guru";
import { parseGuruDraft } from "../lib/guru-import";
export function GuruImport({ notes, onApply }: { notes: string | null; onApply: (notes: string) => void }) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const [approved, setApproved] = useState(false);
  const result = parseGuruDraft(raw);
  const combined = result ? appendGuruNote(notes, result.draft) : (notes ?? "");
  function clear() { setOpen(false); setRaw(""); setApproved(false); }
  return <div className="rounded-lg border border-ink-200 p-3">
    <Button type="button" variant="outline" size="sm" aria-expanded={open} onClick={() => open ? clear() : setOpen(true)}>Import local Guru draft (experimental)</Button>
    {open && <div className="mt-3 space-y-3">
      <p className="text-xs text-ink-700">For synthetic test reports only. Paste the JSON package from your local Guru Studio. No model calls are made by this website.</p>
      <Textarea aria-label="Local Guru draft JSON" value={raw} maxLength={30000} onChange={e => { setRaw(e.target.value); setApproved(false); }} placeholder="Paste draft package here" />
      {raw.trim() && !result && <p role="alert" className="text-xs text-danger">Invalid or oversized draft package.</p>}
      {result && <>
        <div className="whitespace-pre-wrap rounded-lg bg-brand-50 p-3 text-sm">{result.draft}</div>
        <div className="text-xs text-ink-700"><strong>Verification required</strong><ul className="ml-4 list-disc">{result.verification.length ? result.verification.map((v,i) => <li key={i}>{v}</li>) : <li>No specific checks supplied. Verify all observations.</li>}</ul></div>
        <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)} />I have verified this draft against my own observations and evidence.</label>
        <Button type="button" size="sm" disabled={!approved || combined.length > 4000 || combined === (notes ?? "")} onClick={() => { onApply(combined); clear(); }}>Append verified draft to notes</Button>
        {combined.length > 4000 && <p className="text-xs">This would exceed the notes limit.</p>}
      </>}
      <p className="text-xs text-ink-500">Existing notes remain intact. Normal report saving and permissions still apply.</p>
    </div>}
  </div>;
}
