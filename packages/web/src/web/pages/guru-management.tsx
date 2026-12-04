import { Link } from "wouter";
import { ShieldCheck, Sparkles, CheckCircle2, FlaskConical } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { Card, SectionTitle } from "../components/ui/field";
import { Loading, ErrorNote } from "../components/empty-state";
import { useMe } from "../queries/account";
import { OBSERVATION_GROUPS } from "../lib/guru";

const available = [
  ["Public assistant", "Approved English and Spanish FAQs, matched in the browser."],
  ["Smart Fill", "Drafts from selected ratings and explicitly confirmed observations."],
  ["Smart Comments", "Item-specific suggestions from the built-in vocabulary."],
  ["Report Review", "Advisory checks on saved conventional inventory reports."],
  ["Guru Compare", "Recorded rating differences for linked check-in/check-out items."],
  ["Tidy wording", "Conservative whitespace formatting, not generative rewriting."],
];
export default function GuruManagement() {
  const me = useMe();
  if (me.isLoading || me.isPending) return <AppShell title="Guru Management" back="/account"><Loading /></AppShell>;
  if (me.error || me.data?.role !== "admin") return <AppShell title="Guru Management" back="/account"><ErrorNote error={new Error("Administrator access required.")} /></AppShell>;
  return <AppShell title="Guru Management" subtitle="Beta capabilities and inventory vocabulary" back="/account">
    <div className="space-y-4">
      <Link href="/guru-training" className="block rounded-xl bg-brand-800 p-4 text-white"><p className="font-semibold">Guru Training Centre</p><p className="mt-1 text-xs text-white/80">Teach Guru with approved photos, manage examples and evaluate Ollama.</p></Link>
      <Card className="p-4">
        <div className="flex items-center gap-2 text-brand-800"><ShieldCheck className="size-5" /><SectionTitle>Operating mode</SectionTitle></div>
        <p className="mt-2 text-sm font-semibold">Local rules · No external inference calls</p>
        <p className="mt-1 text-xs text-ink-700">No paid AI API or model server is connected to these Guru features. Existing website hosting and storage costs still apply.</p>
      </Card>
      <Card className="p-4">
        <SectionTitle>Implemented features</SectionTitle>
        <ul className="mt-3 space-y-3">{available.map(([title, body]) => <li key={title} className="flex gap-2">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-800" /><div><p className="text-sm font-medium">{title}</p><p className="text-xs text-ink-700">{body}</p></div>
        </li>)}</ul>
      </Card>
      <Card className="p-4">
        <div className="flex items-center gap-2"><Sparkles className="size-5 text-brand-800"/><SectionTitle>Built-in vocabulary</SectionTitle></div>
        <p className="mt-2 text-xs text-ink-700">Read-only preview of the current code-based library. Nothing is applied automatically.</p>
        {Object.entries(OBSERVATION_GROUPS).map(([group, words]) => <details key={group} className="mt-3 rounded-lg border border-ink-200 p-3">
          <summary className="cursor-pointer text-sm font-medium capitalize">{group} ({words.length})</summary>
          <p className="mt-2 text-xs text-ink-700">{words.join(" · ")}</p>
        </details>)}
      </Card>
      <Card className="p-4">
        <div className="flex items-center gap-2"><FlaskConical className="size-5 text-brand-800"/><SectionTitle>Experimental model</SectionTitle></div>
        <p className="mt-2 text-sm">Advanced rewriting and photograph analysis are not enabled on this website.</p>
        <p className="mt-1 text-xs text-ink-700">The independent local prototype must be evaluated before customer use. This page does not expose report data, configure an AI provider or track usage.</p>
      </Card>
      <Link href="/guru-demo" className="block text-center text-sm text-brand-800 underline">Open synthetic Guru demo</Link>
      <Link href="/account" className="block text-center text-sm text-brand-800 underline">Back to account</Link>
    </div>
  </AppShell>;
}
