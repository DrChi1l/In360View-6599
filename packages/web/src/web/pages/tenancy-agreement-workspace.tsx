import { TENANCY_SIGNING_PRICE } from "../lib/tenancy-signing-price";
import { additionalParagraphs } from "../../shared/tenancy-signing";
import { useEffect, useId, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { AuthPanel, type AuthMode } from "../components/auth-panel";
import { Loading } from "../components/empty-state";
import { authClient } from "../lib/auth";
import { useMe } from "../queries/account";
import { clauses } from "../lib/tenancy-agreement-clauses";
import { blankDraft, draftIssues, exampleDraft, poundsToPence, type TenancyDraft } from "../lib/tenancy-draft";
import TenancySigningOwner from "./tenancy-signing-owner";
import "./tenancy-agreement-workspace.css";

const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const dateFmt = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
const gov = "https://www.gov.uk/guidance/tenancy-agreements-written-information-for-your-tenant";
const hub = "/tenancy-onboarding";
const workspace = hub + "/workspace";
const samplePath = hub + "/example";

const fields: { key: Exclude<keyof TenancyDraft, "eligible" | "additionalTerms">; label: string; kind?: "date" | "money" | "text"; required?: boolean; multi?: boolean; hint?: string }[] = [
  { key: "landlord", label: "Landlord names", required: true, multi: true, hint: "Full legal name of every landlord, one per line." },
  { key: "tenants", label: "Tenant names", required: true, multi: true, hint: "Full legal name of every tenant, one per line." },
  { key: "property", label: "Property address in England", required: true, multi: true },
  { key: "notices", label: "Postal address for landlord notices", required: true, multi: true, hint: "Use a postal address in England or Wales." },
  { key: "repairs", label: "Repairs contact", required: true, hint: "Landlord or authorised agent, with phone or email." },
  { key: "moveIn", label: "Tenancy start date", required: true, kind: "date", hint: "Use the 1st to the 28th. Rent will fall due on the same day each month." },
  { key: "rent", label: "Monthly rent (£)", required: true, kind: "money" },
  { key: "deposit", label: "Tenancy deposit (£)", required: true, kind: "money", hint: "Enter 0 if none. This does not protect the deposit." },
  { key: "included", label: "Bills included in the rent", hint: "List each one. Leave empty if none." },
  { key: "direct", label: "Bills paid direct by the tenant", hint: "List each one. No separate sums payable to the landlord in this version." },
  { key: "occupiers", label: "Other permitted occupiers", hint: "Only include people who are not named as tenants." },
  { key: "inventory", label: "Check-in inventory reference", hint: "Document title and date, if available." },
  { key: "annexes", label: "Annexes forming part of the agreement", hint: "Document title and version. Leave empty if none." },
];

function Doc({ data, sample = false }: { data: TenancyDraft; sample?: boolean }) {
  const date = new Date(data.moveIn + "T00:00:00.000Z");
  const rent = money.format(poundsToPence(data.rent)! / 100);
  const deposit = money.format(poundsToPence(data.deposit)! / 100);
  const rows = [
    ["Landlord(s)", data.landlord], ["Tenant(s)", data.tenants], ["Property", data.property],
    ["Landlord’s notice address", data.notices], ["Repairs and day-to-day contact", data.repairs],
    ["First day of possession", dateFmt.format(date)], ["Rent", rent + " per month"],
    ["First rent payment", rent + " due on the start date, only after both sides have signed."],
    ["Ongoing rent", rent + " due each month on day " + date.getUTCDate() + ", starting the following month. Pay the landlord or authorised agent by the method they confirm."],
    ["Tenancy deposit", deposit], ["Bills included in the rent", data.included || "None"],
    ["Bills payable separately to the landlord or a connected person", "None"],
    ["Bills paid direct", data.direct || "None listed"], ["Other permitted occupiers", data.occupiers || "None"],
    ["Inventory reference", data.inventory || "To be supplied at check-in"],
    ["Annexes forming part of the agreement", data.annexes || "None"],
  ];
  return <article className="iv-agreement-doc" aria-label={sample ? "Fictional agreement example" : "Prepared agreement draft"}>
    <p className="iv-doc-label">In360View · England · v0.1</p>
    <h2>Assured Periodic Tenancy Agreement</h2>
    <p className="iv-draft">{sample ? "Fictional example. Not for signing." : "Draft for legal review. Not for signing."}</p>
    <p>The landlord lets the property below to the tenant from the start date. The tenancy is periodic from the outset and has no fixed end date.</p>
    <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p>In360View supplies the software. It is not a party to the tenancy and does not receive rent or the deposit.</p>
    {clauses.map(c => <section key={c.title}><h3>{c.title}</h3>{c.paragraphs.map(s => <p key={s}>{s}</p>)}</section>)}
    {additionalParagraphs(data).length > 0 && <section><h3>Additional property-specific clauses</h3>{additionalParagraphs(data).map((p, i) => <p key={i}>{p}</p>)}</section>}
    <section><h3>Signing</h3><p>Once the agreement is final, the landlord and all tenants should sign the same version. Give each tenant the required written terms before agreeing the tenancy. No signature can be collected on this draft.</p></section>
  </article>;
}

function Page({ title, children }: { title: string; children: React.ReactNode }) {
  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots"; robots.content = "noindex, nofollow";
    document.head.append(robots);
    const old = document.title; document.title = title + " | In360View";
    return () => { robots.remove(); document.title = old; };
  }, [title]);
  return <div className="iv-tenancy bg-canvas min-h-screen">
    <header className="iv-no-print border-b border-ink-100 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-4">
        <Link href="/" aria-label="In360View home"><img width={133} src="/images/logo-wordmark.png" alt="In360View" /></Link>
        <Link href={hub} className="text-sm font-semibold text-brand-800 underline-offset-4 hover:underline">Tenancy Onboarding</Link>
      </div>
    </header>
    <main className="mx-auto max-w-5xl space-y-5 px-5 py-8">
      <h1 className="iv-no-print text-3xl font-bold tracking-tight text-brand-900">{title}</h1>
      {children}
    </main>
  </div>;
}
const panel = "rounded-2xl border border-ink-100 bg-white p-5 sm:p-7";
const primary = "inline-flex min-h-11 items-center rounded-xl bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900";
const secondary = "inline-flex min-h-11 items-center rounded-xl border border-ink-200 bg-white px-4 py-2 text-sm font-semibold text-brand-900";
export function TenancyAgreementExample() {
  return <Page title="Example tenancy agreement">
    <div className={panel + " iv-no-print flex flex-wrap items-center justify-between gap-4"}>
      <p className="max-w-lg text-sm text-ink-700">See what a completed In360View draft looks like before creating an account. All details below are fictional.</p>
      <Link href={workspace} className={primary}>Create a landlord account</Link>
    </div>
    <div className={panel}><Doc data={exampleDraft} sample /></div>
  </Page>;
}

function DraftEditor() {
  const scopeId = useId();
  const [draft, setDraft] = useState<TenancyDraft>(blankDraft);
  const [output, setOutput] = useState<TenancyDraft | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  function prepare(e: FormEvent) {
    e.preventDefault();
    const issues = draftIssues(draft);
    setErrors(issues);
    if (!issues.length) setOutput({ ...draft });
  }
  return <>
    <div className={panel + " iv-no-print space-y-2 text-sm text-ink-700"}>
      <p><strong>Prepare a draft for a standard monthly private let of a whole home in England.</strong> The draft stays in this tab until you choose to freeze it for signing where available. Print or save an unfinished draft as a PDF before you leave.</p>
      <p><strong>{TENANCY_SIGNING_PRICE} one-off for an In360View agreement with online signing when payments open. No subscription required.</strong> Free during the pilot; checkout is not open.</p>
      <p>Check that the agreement fits the property and parties before using it. See <a className="underline" href={gov} target="_blank" rel="noreferrer">the required written information on GOV.UK</a>.</p>
      <Link href={samplePath} className="font-semibold text-brand-800 underline">View a completed example</Link>
    </div>
    <form onSubmit={prepare} autoComplete="off" className={panel + " iv-no-print grid gap-4 sm:grid-cols-2"}>
      {fields.map(f => <label key={f.key} className="grid content-start gap-1 text-sm font-semibold">
        {f.label}
        {f.multi ? <textarea required={f.required} rows={2} maxLength={280} value={draft[f.key]} onChange={e => { setDraft({ ...draft, [f.key]: e.target.value }); setOutput(null); setErrors([]); }} className="w-full rounded-lg border border-ink-200 p-2 font-normal" />
          : <input required={f.required} type={f.kind === "date" ? "date" : "text"} inputMode={f.kind === "money" ? "decimal" : undefined} maxLength={f.kind === "money" ? 9 : 280} value={draft[f.key]} onChange={e => { setDraft({ ...draft, [f.key]: e.target.value }); setOutput(null); setErrors([]); }} className="min-h-11 w-full rounded-lg border border-ink-200 p-2 font-normal" />}
        {f.hint && <span className="text-xs font-normal text-ink-500">{f.hint}</span>}
      </label>)}
      <label className="grid gap-1 text-sm font-semibold sm:col-span-2">
        Additional property-specific clauses (optional)
        <textarea rows={4} maxLength={2000} value={draft.additionalTerms ?? ""} onChange={e => { setDraft({ ...draft, additionalTerms: e.target.value }); setOutput(null); setErrors([]); }} className="w-full rounded-lg border border-ink-200 p-2 font-normal" />
        <span className="text-xs font-normal text-ink-500">One clause per line. These are added separately without editing the core template. Don’t add clauses that conflict with the agreement or the tenant’s legal rights.</span>
      </label>
      <label htmlFor={scopeId} className="flex items-start gap-2 text-sm sm:col-span-2"><input id={scopeId} type="checkbox" checked={draft.eligible} onChange={e => { setDraft({ ...draft, eligible: e.target.checked }); setOutput(null); setErrors([]); }} className="mt-1" /> <span>This is a standard new private whole-home letting in England, with no special possession ground, separate bill charges to the landlord, guarantor or atypical terms.</span></label>
      {errors.length > 0 && <ul role="alert" className="list-disc space-y-1 pl-5 text-sm text-red-800 sm:col-span-2">{errors.map(e => <li key={e}>{e}</li>)}</ul>}
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <button type="submit" className={primary}>Prepare agreement draft</button>
        {output && <button type="button" className={secondary + " iv-draft-button"} onClick={() => window.print()}>Print / save draft as PDF</button>}
      </div>
      {output && <p className="text-sm text-ink-700 sm:col-span-2" role="status">Draft prepared below. Print or save a copy now.</p>}
    </form>
    {output && <div className={panel + " iv-print-target"}><Doc data={output} /></div>}
    <TenancySigningOwner draft={output} />
  </>;
}

function LandlordGate({ userId }: { userId: string }) {
  const me = useMe();
  if (me.isPending) return <Loading label="Checking your landlord account…" />;
  if (me.isError || !me.data || me.data.id !== userId) return <p role="status" className={panel}>We couldn’t verify this account. Refresh or sign in again.</p>;
  if (me.data.disabled || me.data.role !== "landlord") return <div className={panel + " space-y-3"}>
    <p>This workspace is for landlord accounts. You can still browse the public example.</p>
    <Link className={secondary} href={samplePath}>View example</Link>
  </div>;
  return <DraftEditor />;
}

export default function TenancyAgreementWorkspace() {
  const session = authClient.useSession();
  const [mode, setMode] = useState<AuthMode>("signup");
  const id = session.data?.user.id;
  return <Page title="Landlord agreement workspace">
    {session.isPending ? <Loading label="Opening your workspace…" /> : id
      ? <LandlordGate key={id} userId={id} />
      : <div className="grid items-start gap-5 sm:grid-cols-[1fr_1.15fr]">
          <div className={panel + " space-y-3"}>
            <h2 className="text-xl font-bold text-brand-900">Prepare your own agreement draft</h2>
            <p className="text-sm text-ink-700">Create a landlord account or sign in to enter your own details and generate a printable draft. If asked to verify your email, confirm it and then sign in here.</p>
            <Link href={samplePath} className={secondary}>View fictional example</Link>
          </div>
          <div className={panel}><AuthPanel mode={mode} onModeChange={setMode} initialRole="landlord" /></div>
        </div>}
  </Page>;
}
