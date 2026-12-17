import { useState } from "react";
import { Link } from "wouter";
import { Sparkles, ShieldCheck, ArrowLeft } from "lucide-react";
import { PublicHomeLink } from "../components/public-home-link";
import { Logo } from "../components/logo";
import { Button } from "../components/ui/button";
import { Card, Input } from "../components/ui/field";
import { ConditionPicker, CleanlinessPicker } from "../components/chip-picker";
import { GuruReport } from "../components/guru-report";
import { GuruCompare } from "../components/guru-compare";

export default function GuruDemo() {
  const [item, setItem] = useState("Kitchen worktop");
  const [condition, setCondition] = useState<string | null>("fair");
  const [cleanliness, setCleanliness] = useState<string | null>("generally_clean");
  const [notes, setNotes] = useState<string | null>("");
  const [version, setVersion] = useState(0);
  function reset() { setItem("Kitchen worktop"); setCondition("fair"); setCleanliness("generally_clean"); setNotes(""); setVersion(v=>v+1); }
  return <div className="min-h-screen bg-canvas">
    <header className="border-b border-ink-100 bg-white"><div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
      <PublicHomeLink><Logo size={26} withTagline /></PublicHomeLink>
      <Link href="/" className="flex items-center gap-1 text-sm text-brand-800"><ArrowLeft className="size-4"/>Home</Link>
    </div></header>
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <div><p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-800"><Sparkles className="size-4"/>Guru beta demonstration</p>
      <h1 className="mt-3 text-3xl font-bold text-ink-900">Try intelligent inventory assistance.</h1>
      <p className="mt-2 text-sm text-ink-700">Explore Smart Fill, specialist comments and rating comparisons without an account. This demo is rule-based; it does not analyse photos or use a generative AI model.</p></div>
      <Card className="space-y-4 p-4">
        <div className="flex items-center gap-2 text-sm font-medium text-brand-800"><ShieldCheck className="size-5"/>Fictional sample · nothing is saved</div>
        <p className="text-xs text-ink-700">Select a sample item and ratings. Only select observations you wish to simulate. Do not enter personal or property details.</p>
        <label className="block text-sm font-medium">Sample item<select className="mt-1 block w-full rounded-lg border border-ink-200 bg-white p-3" value={item} onChange={e=>{setItem(e.target.value);setNotes("");setVersion(v=>v+1);}}>
          {["Kitchen worktop","Walls","Flooring","Oven & hob","Bathroom sink","Sofa","Windows"].map(name=><option key={name}>{name}</option>)}</select></label>
        <ConditionPicker value={condition} onChange={setCondition}/>
        <CleanlinessPicker value={cleanliness} onChange={setCleanliness}/>
        <GuruReport key={"fill"+version} itemName={item} condition={condition} cleanliness={cleanliness} notes={notes} onApply={setNotes}/>
        <GuruCompare key={"compare"+version} previous={{condition:"good",cleanliness:"clean"}} current={{condition,cleanliness}} notes={notes} onApply={setNotes}/>
        <div><label htmlFor="sample-notes" className="text-sm font-semibold">Sample report notes</label><Input id="sample-notes" readOnly value={notes??""} placeholder="Approve a suggestion to see it here." className="mt-2"/>
        {notes && <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-brand-50 p-3 text-sm">{notes}</p>}</div>
        <Button type="button" variant="outline" onClick={reset}>Reset demonstration</Button>
      </Card>
      <p className="text-xs text-ink-500">Demo output is not an inspection or a report. Photo analysis is in local experimental development.</p>
    </main>
  </div>;
}
