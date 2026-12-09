import { useId, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, FileCheck2, FileText, FlaskConical, LockKeyhole, Printer, RotateCcw, ShieldCheck, Signature } from "lucide-react";
import "./move-in-agreement-demo.css";

const sample = {
  landlord: "Morgan Sample", tenant: "Alex Example", address: "12 Example Court, High Wycombe",
  start: "2027-01-19", rent: "1050", interval: "month", dueDay: "1",
};
type Terms = typeof sample;
type Frozen = Readonly<{ version: number; terms: Readonly<Terms>; created: string }>;
type Signed = Readonly<{ frozen: Frozen; name: string; signed: string }>;
type Step = "draft" | "landlord" | "tenant";
const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });
const dateOnly = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });
const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
function displayDate(value: string) {
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) ? dateOnly.format(date) : value;
}
function rows(terms: Readonly<Terms>) {
  return [
    ["Landlord", terms.landlord], ["Tenant", terms.tenant], ["Property", terms.address],
    ["Proposed tenancy start", displayDate(terms.start)],
    ["Proposed rent", gbp.format(Number(terms.rent)) + " per " + terms.interval],
    ["Proposed rent due", terms.interval === "week" ? terms.dueDay : "Day " + terms.dueDay + " of each month"],
  ];
}
const formFields = [
  { key: "landlord", name: "Sample landlord name", max: 80, placeholder: sample.landlord },
  { key: "tenant", name: "Sample tenant name", max: 80, placeholder: sample.tenant },
  { key: "address", name: "Fictional property address", max: 150, placeholder: sample.address },
] as const;
function Details({ frozen }: { frozen: Frozen }) {
  return <>
    <p className="mid-version">Sample version {frozen.version} · Frozen {frozen.created} UK time</p>
    <dl className="mid-terms">{rows(frozen.terms).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </>;
}

export default function MoveInAgreementDemo() {
  const id = useId();
  const [step, setStep] = useState<Step>("draft");
  const [draft, setDraft] = useState<Terms>({ ...sample });
  const [version, setVersion] = useState(0);
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const [signed, setSigned] = useState<Signed | null>(null);
  const [consent, setConsent] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [showRestart, setShowRestart] = useState(false);

  function update(key: keyof Terms, value: string) {
    setError("");
    setDraft(previous => ({ ...previous, [key]: value, ...(key === "interval" ? { dueDay: value === "week" ? "Monday" : "1" } : {}) }));
  }
  function freeze(terms: Terms) {
    const clean = Object.fromEntries(Object.entries(terms).map(([key, value]) => [key, value.trim()])) as Terms;
    const rent = Number(clean.rent);
    if (!clean.landlord || !clean.tenant || !clean.address || !/^\d{4}-\d{2}-\d{2}$/.test(clean.start) || !Number.isFinite(Date.parse(clean.start)) || !(rent > 0 && rent <= 100000) || !clean.dueDay) {
      setError("Complete the fictional names, address, dates and a positive sample rent."); return;
    }
    const next = version + 1;
    setVersion(next);
    setFrozen(Object.freeze({ version: next, terms: Object.freeze(clean), created: dateTime.format(new Date()) }));
    setSigned(null);
    setConsent(false);
    setName("");
    setError("");
    setStep("landlord");
  }
  function sign(e: FormEvent) {
    e.preventDefault();
    if (!frozen || signed) return;
    if (!consent || !name.trim()) { setError("Tick the sample consent box and enter a fictional signing name."); return; }
    setSigned(Object.freeze({ frozen, name: name.trim(), signed: dateTime.format(new Date()) }));
    setError("");
    setStep("landlord");
  }
  function restart() {
    setStep("draft"); setFrozen(null); setSigned(null); setConsent(false); setName(""); setError(""); setShowRestart(false);
  }
  function openTenant() {
    setError(""); setShowRestart(false); setStep("tenant");
  }

  function printCopy() {
    if (!signed || step !== "landlord") return;
    document.body.classList.add("mid-printing");
    const clean = () => document.body.classList.remove("mid-printing");
    window.addEventListener("afterprint", clean, { once: true });
    window.print();
    window.setTimeout(clean, 30000);
  }
  const print = signed && step === "landlord" && createPortal(
    <article className="mid-print-doc" aria-hidden="true">
      <p>IN360VIEW · TENANCY ONBOARDING</p>
      <h1>Sample signed tenancy terms</h1>
      <p><strong>DEMONSTRATION ONLY. NOT A TENANCY AGREEMENT.</strong></p>
      <Details frozen={signed.frozen} />
      <h2>Simulated signature</h2>
      <p>Typed name: {signed.name}</p><p>Sample consent recorded: {signed.signed} UK time</p>
      <p>No identity check or email delivery took place. This printout is not evidence of a legal agreement or valid service. Store no real information in this demo.</p>
    </article>, document.body,
  );

  return <section className="mid-work" aria-labelledby={id + "-title"}>
    <header className="mid-heading">
      <span className="mid-icon"><FileText size={22} aria-hidden="true" /></span>
      <div><p className="mid-kicker">TENANCY ONBOARDING · WORKFLOW PREVIEW</p><h2 id={id + "-title"}>Sample tenancy agreement</h2><p>Fill in sample terms, freeze a copy and try the tenant signing flow.</p></div>
    </header>
    <p className="mid-caution"><FlaskConical size={17} aria-hidden="true" /><span><strong>Fictional data only.</strong> This is not a legal form or a complete statement of terms. Nothing is saved, uploaded or emailed. Refreshing or leaving the demo clears the draft and signature.</span></p>
    <ol className="mid-steps" aria-label="Agreement demo progress">
      <li data-active={step === "draft"}><span>{step === "draft" ? "1" : <Check size={14} />}</span> Draft terms</li>
      <li data-active={step === "landlord" && !signed}><span>{signed ? <Check size={14} /> : "2"}</span> Freeze sample</li>
      <li data-active={step === "tenant" || !!signed}><span>{signed ? <Check size={14} /> : "3"}</span> Tenant signature</li>
    </ol>

    {step === "draft" && <form className="mid-card" onSubmit={e => { e.preventDefault(); freeze(draft); }}>
      <div className="mid-card-top"><div><h3>1. Enter sample terms</h3><p>Try the example as it is, or change the fictional details below.</p></div><button type="button" className="mid-button mid-secondary" onClick={() => { setDraft({ ...sample }); freeze(sample); }}>Try with example <ArrowRight size={15} /></button></div>
      <div className="mid-fields">
        {formFields.map(field => <label key={field.key} className={field.key === "address" ? "mid-wide" : undefined}>{field.name}<input required value={draft[field.key]} placeholder={field.placeholder} maxLength={field.max} autoComplete="off" onChange={e => update(field.key, e.target.value)} /></label>)}
        <label>Proposed start date<input type="date" required min="2026-05-01" max="2099-12-31" value={draft.start} onChange={e => update("start", e.target.value)} /></label>
        <label>Proposed rent (£)<input type="number" required min="0.01" max="100000" step="0.01" value={draft.rent} onChange={e => update("rent", e.target.value)} /></label>
        <label>Rent interval<select value={draft.interval} onChange={e => update("interval", e.target.value)}><option value="month">Monthly</option><option value="week">Weekly</option></select></label>
        <label>{draft.interval === "week" ? "Day of the week" : "Day of the month"}<select value={draft.dueDay} onChange={e => update("dueDay", e.target.value)}>{(draft.interval === "week" ? ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"] : Array.from({ length: 28 }, (_, i) => String(i + 1))).map(day => <option key={day}>{day}</option>)}</select></label>
      </div>
      {error && <p className="mid-error" role="alert">{error}</p>}
      <div className="mid-actions"><button type="submit" className="mid-button mid-primary"><LockKeyhole size={16} /> Freeze and prepare demo tenant copy</button></div>
    </form>}

    {step === "landlord" && frozen && <section className="mid-card">
      <div className="mid-card-top"><div><p className="mid-kicker">LANDLORD VIEW</p><h3>{signed ? "Sample signed copy" : "2. Sample copy locked"}</h3><p>{signed ? "Keep a copy of the same frozen terms and the simulated signature." : "Open the demo tenant view to see the exact copy they would sign. No email was sent."}</p></div><span className="mid-stamp">{signed ? <FileCheck2 size={16} /> : <LockKeyhole size={15} />}{signed ? "Demo signed" : "Demo frozen"}</span></div>
      <Details frozen={signed?.frozen ?? frozen} />
      {signed && <div className="mid-signature-summary"><Signature size={19} /><div><strong>{signed.name}</strong><small>Sample consent and typed signature · {signed.signed} UK time</small></div></div>}
      <div className="mid-actions">
        {signed ? <button type="button" className="mid-button mid-primary" onClick={printCopy}><Printer size={17} /> Print / save demo PDF</button> :
          <button type="button" className="mid-button mid-primary" onClick={openTenant}>Open demo tenant view <ArrowRight size={17} /></button>}
        <button type="button" className="mid-button mid-secondary" onClick={() => setShowRestart(!showRestart)} aria-expanded={showRestart}><RotateCcw size={16} /> Start a new sample</button>
      </div>
      {showRestart && <div className="mid-restart"><p>This will clear the current frozen copy and its sample signature. Print the signed copy first if you want to keep it.</p><button type="button" className="mid-button mid-secondary" onClick={restart}>Clear and edit a new sample</button></div>}
    </section>}

    {step === "tenant" && frozen && <form className="mid-card mid-tenant" aria-label="Demo tenant view" onSubmit={sign}>
      <div className="mid-card-top"><div><p className="mid-kicker">SEPARATE DEMO TENANT VIEW</p><h3>3. Read and sign the sample</h3><p>These frozen terms cannot be edited here. This simulates the tenant’s view without contacting anyone.</p></div><span className="mid-stamp"><ShieldCheck size={16} /> Demo only</span></div>
      <Details frozen={frozen} />
      <fieldset className="mid-sign">
        <legend>Simulate signing</legend>
        <label className="mid-consent"><input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setError(""); }} /><span>I’ve read this fictional copy and agree to apply a simulated signature. I’m not entering a real tenancy agreement.</span></label>
        <div className="mid-sign-name"><label>Fictional signing name<input value={name} maxLength={80} autoComplete="off" placeholder={frozen.terms.tenant} onChange={e => { setName(e.target.value); setError(""); }} /></label><button type="button" className="mid-button mid-secondary" onClick={() => { setName(frozen.terms.tenant); setError(""); }}>Use sample tenant name</button></div>
      </fieldset>
      {error && <p className="mid-error" role="alert">{error}</p>}
      <div className="mid-actions"><button type="submit" className="mid-button mid-primary"><Signature size={17} /> Sign sample</button><button type="button" className="mid-button mid-secondary" onClick={() => {setStep("landlord"); setError("");}}><ArrowLeft size={16} /> Back without signing</button></div>
    </form>}
    {print}
  </section>;
}
