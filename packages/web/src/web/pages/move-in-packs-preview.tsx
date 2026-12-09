import { TENANCY_PREMIUM_PRICE, TENANCY_SIGNING_PRICE, TENANCY_STANDARD_PRICE } from "../lib/tenancy-signing-price";
import { useEffect, useState, type ChangeEvent } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronDown, CircleHelp, ClipboardList, ExternalLink, Eye, FileCheck2, FileText, FolderOpen, House, LockKeyhole, ShieldCheck, Signature, Upload, X } from "lucide-react";
import { Link } from "wouter";
import { moveInPackRules } from "../lib/move-in-pack-rules";
import { applyDeliveryEvent, checklistStatus, startDeliveryAttempt, type DeliveryAttempt } from "../lib/move-in-delivery";
import MoveInAgreementDemo from "./move-in-agreement-demo";
import "./move-in-packs-preview.css";

const groups = [
  { id: "agreement", title: "Before you agree the tenancy", icon: FileText, index: "01" },
  { id: "occupation", title: "Before the tenant moves in", icon: House, index: "02" },
  { id: "deposit", title: "After receiving the deposit", icon: LockKeyhole, index: "03" },
  { id: "other", title: "Other guidance and special cases", icon: CircleHelp, index: "04" },
] as const;
const roles = ["Landlord", "Letting agent", "Inventory clerk", "Workspace admin"] as const;
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fileTypes: Record<string, readonly string[]> = {
  pdf: ["application/pdf"], jpg: ["image/jpeg"], jpeg: ["image/jpeg"], png: ["image/png"], webp: ["image/webp"],
};
type PreviewFile = { name: string; size: number; revision: string };
const exampleRecipients = ["example-tenant-1", "example-tenant-2"] as const;
const statusLabels = { missing: "Not added", ready: "Ready to send", waiting: "Awaiting delivery", delivered: "Delivered to both", failed: "Delivery failed" };
const maxBytes = 10 * 1024 * 1024;
const fmt = (value: string) => value ? dateFormat.format(new Date(value + "T00:00:00Z")) : "Date not set";
function depositDue(value: string) {
  if (!value) return "Add the receipt date";
  const due = new Date(value + "T00:00:00Z");
  due.setUTCDate(due.getUTCDate() + 29);
  return dateFormat.format(due);
}
const acceptedFiles = ".pdf,.jpg,.jpeg,.png,.webp";

export default function MoveInPacksPreview() {
  const [role, setRole] = useState<(typeof roles)[number]>("Landlord");
  const [active, setActive] = useState<"checklist" | "tenant" | "plans" | "agreement">("checklist");
  const [agreement, setAgreement] = useState("2027-01-12");
  const [moveIn, setMoveIn] = useState("2027-01-19");
  const [received, setReceived] = useState("2027-01-13");
  const [files, setFiles] = useState<Record<string, PreviewFile>>({});
  const [attempts, setAttempts] = useState<Record<string, DeliveryAttempt>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const staged = moveInPackRules.filter(rule => rule.upload && files[rule.id]);
  const uploadable = moveInPackRules.filter(rule => rule.upload);
  const deliveryState = (id: string) => checklistStatus(files[id]?.revision, attempts[id]);
  const delivered = staged.filter(rule => deliveryState(rule.id) === "delivered");
  const sendable = staged.filter(rule => ["ready", "failed"].includes(deliveryState(rule.id)));
  const pending = staged.filter(rule => deliveryState(rule.id) === "waiting");
  const dateConflict = agreement && moveIn && agreement > moveIn;
  const tenant = active === "tenant";
  const signPlanAvailable = role !== "Inventory clerk";
  const canDispatch = signPlanAvailable && !dateConflict;
  function beginSampleDispatch() {
    if (!canDispatch || !sendable.length) return;
    const next = Object.fromEntries(sendable.map(rule => [rule.id,
      startDeliveryAttempt(crypto.randomUUID(), files[rule.id]!.revision, exampleRecipients)
    ]));
    setAttempts(previous => ({ ...previous, ...next }));
  }
  function simulateSampleReceipts(bounce: boolean, firstOnly = false) {
    if (!canDispatch) return;
    setAttempts(previous => {
      const next = { ...previous };
      for (const rule of pending) {
        const attempt = previous[rule.id];
        if (!attempt || attempt.revision !== files[rule.id]?.revision) continue;
        const update = (a: DeliveryAttempt, recipient: string, outcome: "delivered" | "failed") =>
          applyDeliveryEvent(a, { attemptId: a.id, revision: a.revision, recipient, outcome });
        const first = update(attempt, exampleRecipients[0], "delivered");
        next[rule.id] = firstOnly ? first : update(first, exampleRecipients[1], bounce ? "failed" : "delivered");
      }
      return next;
    });
  }
  useEffect(() => {
    const tag = document.createElement("meta");
    tag.name = "robots";
    tag.content = "noindex, nofollow";
    document.head.append(tag);
    const title = document.title;
    document.title = "Tenancy Onboarding preview | In360View";
    return () => { tag.remove(); document.title = title; };
  }, []);
  function stage(id: string, e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    const ext = file.name.split(".").at(-1)?.toLowerCase() ?? "";
    const validType = fileTypes[ext];
    const error = !validType || (file.type && !validType.includes(file.type))
      ? "Choose a PDF, JPG, PNG or WebP file."
      : !file.size || file.size > maxBytes ? "Choose a file between 1 byte and 10 MB." : "";
    setErrors(previous => ({ ...previous, [id]: error }));
    if (!error) {
      const revision = crypto.randomUUID();
      setFiles(previous => ({ ...previous, [id]: { name: file.name, size: file.size, revision } }));
    }
  }
  function remove(id: string) {
    setFiles(previous => {
      const updated = { ...previous };
      delete updated[id];
      return updated;
    });
    setErrors(previous => ({ ...previous, [id]: "" }));
  }
  function view(next: typeof active) {
    setActive(next);
    setNotice("");
  }
  return <div className="move-pack">
    <header className="mp-header"><div className="mp-frame mp-header-inner">
      <Link href="/" className="mp-wordmark" aria-label="In360View home"><img src="/images/logo-wordmark.png" alt="In360View" /></Link>
      <div className="mp-header-right"><span className="mp-preview-label"><span /> Preview workspace</span><Link href="/" className="mp-exit" aria-label="Back to In360View"><ArrowLeft size={15} /> <span>Back to In360View</span></Link></div>
    </div></header>
    <main className="mp-frame">
      <section className="mp-hero" aria-labelledby="mp-title">
        <div className="mp-hero-copy"><div className="mp-eyebrow"><FolderOpen size={16} /> TENANCY WORKSPACE <span /> ENGLAND</div>
          <h1 id="mp-title">Tenancy Onboarding</h1>
          <p>Bring the right documents together for a tenancy, work through the deadlines, and see what the tenant would receive.</p>
          <div className="mp-scope"><ShieldCheck size={17} /> England private assured periodic tenancies only</div>
        </div>
        <div className="mp-hero-art" aria-hidden="true"><div className="mp-art-back" /><div className="mp-art-front"><div/><div/><div/><span><Check size={26} strokeWidth={3} /></span></div><House className="mp-art-home" size={35} strokeWidth={1.5}/></div>
      </section>
      <div className="mp-safety"><LockKeyhole size={17} /><p><strong>Fictional preview.</strong> Use test files only. The browser keeps the file name and size for this session; no real document is read, uploaded or sent. Delivery and signing here are simulations. This preview does not certify compliance.</p></div>
      <div className="mp-safety" style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:12}}><p><strong>Tenancy agreement:</strong> read a full fictional example or sign in as a landlord to prepare your own draft.</p><Link href="/tenancy-onboarding/example" className="mp-exit">View example agreement</Link><Link href="/tenancy-onboarding/workspace" className="mp-exit">Open landlord workspace</Link></div>
      <p className="mp-notice"><strong>Standard {TENANCY_STANDARD_PRICE}/month · Premium {TENANCY_PREMIUM_PRICE}/month.</strong> Optional In360View agreement {TENANCY_SIGNING_PRICE} one-off. Planned prices; checkout isn’t open.</p>
      <div className="mp-controls">
        <nav className="mp-tabs" aria-label="Move-in pack sections">
          <button type="button" aria-current={active === "checklist" ? "page" : undefined} onClick={() => view("checklist")}><ClipboardList size={17} /> Checklist</button>
          <button type="button" aria-current={active === "agreement" ? "page" : undefined} onClick={() => view("agreement")}><Signature size={17} /> Agreement</button>
          <button type="button" aria-current={tenant ? "page" : undefined} onClick={() => view("tenant")}><Eye size={17} /> Tenant view</button>
          <button type="button" aria-current={active === "plans" ? "page" : undefined} onClick={() => view("plans")}><Signature size={17} /> Pricing</button>
        </nav>
        <label className="mp-role"><span>Preview as</span><span className="mp-select"><select value={role} onChange={e => {setRole(e.target.value as typeof role); setNotice("");}}>{roles.map(option => <option key={option}>{option}</option>)}</select><ChevronDown size={15} /></span></label>
      </div>

      {active === "checklist" && <div className="mp-grid">
        <div className="mp-checklist">
          <div className="mp-section-heading"><h2>Document checklist</h2><p>Only confirmed delivery to every required recipient ticks an item. A file on its own never counts.</p></div>
          {groups.map(group => {
            const rules = moveInPackRules.filter(rule => rule.group === group.id);
            if (!rules.length) return null;
            return <section className="mp-card" key={group.id}><div className="mp-group-header">
              <span className="mp-group-icon"><group.icon size={20} /></span><h3>{group.title}</h3><span className="mp-step">{group.index} / {String(groups.length).padStart(2, "0")}</span>
            </div>
            {rules.map(rule => <div className="mp-rule" key={rule.id}>
              <div className="mp-rule-info"><h4>{rule.title}</h4><p>{rule.deadline}</p><p className="mp-issuer"><strong>Source:</strong> {rule.issuer}</p><a className="mp-source" href={rule.sourceUrl} target="_blank" rel="noopener noreferrer">Official guidance <ExternalLink size={12} /></a></div>
              {rule.upload && <div className="mp-file">
                <span className="mp-delivery-state" data-status={deliveryState(rule.id)} aria-live="polite">
                  {deliveryState(rule.id) === "delivered" && <Check size={15} aria-hidden="true" />}
                  {statusLabels[deliveryState(rule.id)]}
                </span>
                {files[rule.id] ? <div className="mp-file-present"><FileCheck2 size={17} /><span><strong>{files[rule.id]?.name}</strong><small>{Math.max(1, Math.round((files[rule.id]?.size ?? 0) / 1024))} KB · staged</small></span><button type="button" className="mp-remove" aria-label={`Remove ${rule.title} file`} onClick={() => remove(rule.id)}><X size={15} /></button></div> :
                  <label className="mp-file-input"><input type="file" accept={acceptedFiles} aria-label={`Choose file for ${rule.title}`} onChange={e => stage(rule.id, e)} /><span><Upload size={15} /> Choose test file</span></label>}
                {!!errors[rule.id] && <p className="mp-error" role="alert">{errors[rule.id]}</p>}
              </div>}
            </div>)}
            </section>;
          })}
        </div>
        <aside className="mp-aside">
          <section className="mp-card mp-property"><span className="mp-eyebrow">FICTIONAL PROPERTY</span><h2>12 Example Court</h2><p>High Wycombe, England</p>
            <div className="mp-status"><span className="mp-dot" /> Draft pack</div>
            <div className="mp-timing"><h3><CalendarDays size={18}/> Example dates</h3>
              <label>Tenancy agreement date <input type="date" value={agreement} onChange={e => setAgreement(e.target.value)} /></label>
              <label>Move-in date <input type="date" value={moveIn} onChange={e => setMoveIn(e.target.value)} /></label>
              <label>Deposit received <input type="date" value={received} onChange={e => setReceived(e.target.value)} /></label>
              {dateConflict && <p className="mp-error" role="alert">Move-in cannot be earlier than the agreement date in this example.</p>}
              <div className="mp-deadline"><span>Deposit deadline, if applicable</span><strong>{depositDue(received)}</strong><small>Receipt date counts as day one.</small></div>
            </div>
          </section>
          <section className="mp-card mp-progress">
            <div className="mp-count"><strong>{delivered.length}</strong><span> / {uploadable.length} sample deliveries complete</span></div>
            <div className="mp-bar" role="progressbar" aria-label="Documents delivered to every example recipient" aria-valuenow={delivered.length} aria-valuemax={Math.max(1, uploadable.length)}><span style={{ width: `${uploadable.length ? delivered.length / uploadable.length * 100 : 0}%` }}/></div>
            <p>{staged.length} test files selected. Nothing on this screen proves compliance.</p>
            <button type="button" className="mp-primary" disabled={!canDispatch || !sendable.length} onClick={beginSampleDispatch}>Simulate send to two tenants <ArrowRight size={17} /></button>
            {pending.length > 0 && <div className="mp-sim-actions">
              <p>Try a sample email provider result:</p>
              <button type="button" className="mp-secondary" disabled={!canDispatch} onClick={() => simulateSampleReceipts(false, true)}>Confirm only one delivery</button>
              <button type="button" className="mp-secondary" disabled={!canDispatch} onClick={() => simulateSampleReceipts(false)}>Confirm both deliveries</button>
              <button type="button" className="mp-secondary" disabled={!canDispatch} onClick={() => simulateSampleReceipts(true)}>Simulate a bounce</button>
            </div>}
            {!signPlanAvailable && <p>Clerks can prepare a pack; sending needs permission.</p>}
            <button type="button" className="mp-secondary" onClick={() => view("tenant")}>Preview tenant pack <Eye size={17} /></button>
          </section>
        </aside>
      </div>}

      <div hidden={active !== "agreement"}>{signPlanAvailable
        ? <MoveInAgreementDemo />
        : <section className="mp-subpage"><h2>Tenancy agreement</h2><p>This example needs a workspace member with authority to agree the tenancy.</p></section>}</div>

      {tenant && <section className="mp-subpage">
        <div className="mp-section-heading"><h2>What the tenant sees</h2><p>Example tenant pack. Only files confirmed as delivered to both example tenants appear here.</p></div>
        <div className="mp-grid">
          <section className="mp-card mp-tenant">
            <div className="mp-tenant-title"><span className="mp-group-icon"><House size={20} /></span><div><h3>12 Example Court</h3><p>Move-in {fmt(moveIn)}</p></div></div>
            {delivered.length ? <ul>{delivered.map(rule => <li key={rule.id}><FileCheck2 size={18} /><div><strong>{rule.title}</strong><small>{files[rule.id]?.name}</small></div><span>Sample</span></li>)}</ul> :
              <p className="mp-empty">No confirmed deliveries yet. Try the simulation from the checklist.</p>}
            {dateConflict && <p className="mp-error" role="alert">Correct the sample agreement and move-in dates first.</p>}
            <button type="button" onClick={() => view("checklist")} className="mp-secondary"><ArrowLeft size={16} /> Back to checklist</button>
          </section>
          <aside className="mp-card mp-receipt"><span className="mp-group-icon"><Signature size={20} /></span><h3>Premium delivery record</h3><p>Sending, acknowledgement and signatures are separate events. The checklist simulates email delivery only. An acknowledgement or signature is a separate action.</p>
            <dl><div><dt>Delivery</dt><dd>Not sent</dd></div><div><dt>Acknowledgement</dt><dd>Not requested</dd></div><div><dt>Signature</dt><dd>Not requested</dd></div></dl>
            <button type="button" className="mp-secondary" onClick={() => setNotice(signPlanAvailable ? "This preview never sends documents or requests signatures." : "Clerks can prepare a draft. A workspace member with sending permission would send it.")}><LockKeyhole size={16} /> About sending</button>
            {notice && <p className="mp-notice" role="status">{notice}</p>}
          </aside>
        </div>
      </section>}

      {active === "plans" && <section className="mp-subpage" aria-labelledby="tenancy-pricing">
        <div className="mp-section-heading"><h2 id="tenancy-pricing">Tenancy Onboarding pricing</h2><p>Planned prices. The agreement pilot is free. Paid plans, real document uploads, and signed receipts aren’t available yet.</p></div>
        <div className="mp-plans">
          <article className="mp-card mp-plan">
            <div className="mp-plan-head"><h3>Standard</h3><span>PLANNED</span></div>
            <div className="mp-price"><strong>{TENANCY_STANDARD_PRICE}</strong><span>per month</span></div>
            <ul>{["Your own landlord portal and move-in checklist","Upload and send documents to tenants, including your own tenancy agreement","Arrange signing yourself if you use your own agreement"].map(feature => <li key={feature}><Check size={17} aria-hidden="true" />{feature}</li>)}</ul>
          </article>
          <article className="mp-card mp-plan mp-plan-accent">
            <div className="mp-plan-head"><h3>Premium</h3><span>PLANNED</span></div>
            <div className="mp-price"><strong>{TENANCY_PREMIUM_PRICE}</strong><span>per month</span></div>
            <ul>{["Everything in Standard, including uploads and sending","Request online signatures on your own tenancy agreement","Generate a separate document receipt for tenants to sign and track progress in the portal"].map(feature => <li key={feature}><Check size={17} aria-hidden="true" />{feature}</li>)}</ul>
          </article>
          <article className="mp-card mp-plan" style={{ gridColumn: "1 / -1" }}>
            <div className="mp-plan-head"><h3>Need a tenancy agreement?</h3><span>OPTIONAL ONE-OFF</span></div>
            <div className="mp-price"><strong>{TENANCY_SIGNING_PRICE}</strong><span>per agreement</span></div>
            <p>Add your tenancy details and property-specific clauses without changing the core template. Download it or request online signatures for that agreement, with either plan or without a subscription. The portal tracker remains Premium-only.</p>
            <p>No purchase needed if you already have an agreement. There is no separate charge for other onboarding documents.</p>
            <Link href="/tenancy-onboarding/example" className="mp-exit">View example agreement</Link>
          </article>
        </div>
      </section>}
      <footer className="mp-footer"><ShieldCheck size={16} /> Preview only. Check applicability for the tenancy and get your documents reviewed before sending.</footer>
    </main>
  </div>;
}
