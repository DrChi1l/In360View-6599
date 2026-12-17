import { useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { Link } from "wouter";
import { PublicHomeLink } from "../components/public-home-link";
import { Logo } from "../components/logo";
import { usePublicSeo } from "../lib/public-seo";
import { softwarePrice, softwarePricing } from "../lib/software-pricing";

const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-5 text-sm font-bold text-white hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800";
const secondary = "inline-flex min-h-12 items-center justify-center rounded-xl border border-ink-200 bg-white px-5 text-sm font-semibold text-brand-800 hover:border-brand-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800";

const plans = [{"name":"Solo","price":softwarePricing.soloMonthly,"people":1,"properties":50,"accent":"#F8C050","ink":"#705000","tint":"#FFF6DD","description":"For independent clerks","cta":"Join the software waitlist","features":["Mobile app and web workspace","Branded reports and tenant review"]},{"name":"Duo","price":39,"people":2,"properties":100,"accent":"#D81858","ink":"#8A1740","tint":"#FFF0F5","description":"Planned for two-person businesses","cta":"Ask about Duo","features":["Shared workspace","Separate logins","Core reporting tools"]},{"name":"Team","price":49,"people":3,"properties":100,"accent":"#00A8D0","ink":"#006575","tint":"#E8F8FB","description":"Planned small-team pilot","cta":"Ask about Team","features":["Shared workspace","Invite and assign clerks","Core reporting tools"]},{"name":"Pro","price":99,"people":10,"properties":500,"accent":"#12065C","ink":"#12065C","tint":"#F0EEFB","description":"Planned for larger teams","cta":"Ask about Pro","features":["Shared workspace","Invite and assign clerks","Core reporting tools"]}] as const;

type PlanName = typeof plans[number]["name"];
type FeatureStatus = "included" | "planned" | "excluded";
type Feature = readonly [label: string, solo: FeatureStatus, duo: FeatureStatus, team: FeatureStatus, pro: FeatureStatus];
const planCell: Record<PlanName, 1 | 2 | 3 | 4> = { Solo: 1, Duo: 2, Team: 3, Pro: 4 };

const featureGroups: { title: string; showLimits?: boolean; rows: readonly Feature[] }[] = [
  { title: "Core features across all plans", rows: [
    ["Web workspace", "included", "planned", "planned", "planned"],
    ["iPhone & Android apps", "included", "planned", "planned", "planned"],
    ["Inventory-only reports", "included", "planned", "planned", "planned"],
    ["Check-in and check-out reports", "included", "planned", "planned", "planned"],
    ["Mid-term inspections", "included", "planned", "planned", "planned"],
    ["Room-by-room condition, cleanliness & photos", "included", "planned", "planned", "planned"],
    ["Keys, meter readings & alarms", "included", "planned", "planned", "planned"],
    ["Offline capture & later sync", "included", "planned", "planned", "planned"],
    ["Reports grouped by property & tenancy", "included", "planned", "planned", "planned"],
    ["Check-out compared with linked check-in", "included", "planned", "planned", "planned"],
    ["PDF reports with your logo", "included", "planned", "planned", "planned"],
    ["Separate downloadable audit trail", "included", "planned", "planned", "planned"],
    ["Private check-in and check-out review links", "included", "planned", "planned", "planned"],
    ["Tenant comments, photos & signatures", "included", "planned", "planned", "planned"],
    ["Review feedback before finalising", "included", "planned", "planned", "planned"],
    ["Download or share finished PDFs", "included", "planned", "planned", "planned"],
  ] },
  { title: "What changes by plan", showLimits: true, rows: [
    ["Separate team logins", "excluded", "planned", "planned", "planned"],
    ["Shared team workspace", "excluded", "planned", "planned", "planned"],
    ["Assign inspections to clerks", "excluded", "excluded", "planned", "planned"],
  ] },
  { title: "Not part of these plans", rows: [
    ["White-label website on your own domain", "excluded", "excluded", "excluded", "excluded"],
    ["Outsourcing marketplace", "excluded", "excluded", "excluded", "excluded"],
    ["Contractor payment processing", "excluded", "excluded", "excluded", "excluded"],
  ] },
];

function FeatureMark({ status }: { status: FeatureStatus }) {
  if (status === "planned") {
    return <span className="inline-block rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">Planned</span>;
  }
  const included = status === "included";
  const Icon = included ? Check : X;
  return <span className={included ? "inline-flex text-brand-800" : "inline-flex text-ink-600"}>
    <Icon size={17} strokeWidth={2.4} aria-hidden="true"/>
    <span className="sr-only">{included ? "Included" : "Not included"}</span>
  </span>;
}

function Benefits({ items }: { items: readonly string[] }) {
  return <ul className="mt-5 space-y-3 text-sm leading-relaxed text-ink-700">
    {items.map(item => <li key={item} className="flex items-start gap-2.5"><Check size={17} className="mt-0.5 shrink-0 text-brand-800" aria-hidden="true"/><span>{item}</span></li>)}
  </ul>;
}

export default function SoftwarePricing() {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const yearly = billing === "yearly";
  const period = yearly ? "year" : "month";
  const annualAmount = (plan: (typeof plans)[number]) => plan.name === "Solo" ? softwarePricing.soloAnnual : softwarePrice(plan.price, "yearly");
  usePublicSeo(
    "Inventory software pricing for UK clerks | In360View",
    "Explore the planned In360View monthly subscription for independent inventory clerks and the Founding 50 early-access offer. No per-report fees or commission.",
    "/software-pricing",
  );
  return <div className="min-h-screen bg-white text-ink-900">
    <header className="border-b border-ink-100 bg-white">
      <div className="mx-auto flex min-h-[74px] max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
        <PublicHomeLink><Logo size={25}/></PublicHomeLink>
        <Link href="/prices" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-800 underline decoration-brand-200 underline-offset-4">Inspection prices</Link>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
      <section aria-labelledby="software-pricing-title" className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[.17em] text-brand-800">Software pricing · UK</p>
        <h1 id="software-pricing-title" className="mt-3 text-[clamp(2.2rem,6vw,3.8rem)] font-extrabold leading-[1.08] tracking-tight">Software plans for inventory clerks.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-ink-700 sm:text-lg">Run inspections under your own brand, keep your clients and keep what you earn. No per-report fees and no commission on jobs you carry out.</p>
      </section>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <fieldset className="inline-flex rounded-xl border border-ink-200 bg-white p-1">
          <legend className="sr-only">Billing period</legend>
          {(["monthly", "yearly"] as const).map(option => <label key={option} className="cursor-pointer">
            <input className="peer sr-only" type="radio" name="billing-period" value={option} checked={billing === option} onChange={() => setBilling(option)}/>
            <span className="inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold capitalize text-brand-800 peer-checked:bg-brand-800 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-800">{option}</span>
          </label>)}
        </fieldset>
        <p className="text-sm text-ink-700">Planned pricing. Annual pricing is shown separately.</p>
      </div>
      <section aria-label="Software plans" className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map(plan=><article key={plan.name} className="flex min-w-0 flex-col rounded-2xl border border-ink-200 bg-white px-5 pb-5 pt-4 shadow-sm" style={{borderTop:`4px solid ${plan.accent}`}}>
          <h2 className="text-xl font-extrabold" style={{color:plan.ink}}>{plan.name}</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-700">{plan.description}</p>
          <p className="mt-4 text-3xl font-extrabold text-brand-900">£{yearly ? annualAmount(plan) : plan.price}<span className="text-sm font-semibold"> / {period}</span></p>
          <p className="mt-1 text-xs text-ink-700">{yearly?`or £${plan.price} monthly`:`or £${annualAmount(plan)} annually upfront`}</p>
          {plan.name==="Solo" && !yearly && <p className="mt-2 text-xs font-semibold text-ink-700">New sign-ups: 14 days free, then £19 for your first paid month if you subscribe.</p>}
          <div className="mt-4 flex-1 rounded-xl px-3 pb-4 pt-px" style={{background:plan.tint}}><Benefits items={[plan.people===1?"1 clerk account":`Up to ${plan.people} people, including the owner`,`Up to ${plan.properties} active properties`,...plan.features]}/></div>
          <a className={`${plan.name==="Solo"?primary:secondary} mt-4`} href={plan.name==="Solo"?softwarePricing.waitlistHref:`mailto:in360view@outlook.com?subject=In360View%20${plan.name}`}>{plan.cta}</a>
        </article>)}
      </section>
      <aside aria-label="Founding 50 offer" className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-200 bg-brand-50 p-5">
        <div className="max-w-xl"><h2 className="text-lg font-bold text-brand-900">Founding 50</h2><p className="mt-1 text-sm text-ink-700">For new sign-ups: 14 days free from activation, then £19 for your first paid month and £29/month from your second paid month if you subscribe. Founding 50 includes 50 active properties and the Academy.{import.meta.env.VITE_REPORT_TEMPLATE_STUDIO==="1"?" The Report Template Studio is included, with five cover designs and no separate charge.":""} No card to join and no automatic charge.</p></div>
        <a className={primary} href={softwarePricing.waitlistHref}>Join the Founding 50 waitlist <ArrowRight size={16} aria-hidden="true"/></a>
      </aside>
      <p className="mt-5 max-w-3xl text-sm leading-relaxed text-ink-700">These are planned prices. Joining the waitlist doesn’t start a subscription. We’ll confirm the total price, including any applicable VAT, and the terms before you decide whether to pay.</p>
      <section id="compare-plans" className="mt-12 scroll-mt-6" aria-labelledby="workflow-benefits-title">
        <h2 id="workflow-benefits-title" className="text-3xl font-bold tracking-tight">Compare software plans</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-700">Duo, Team and Pro aren’t on sale yet. Founding 50 includes Solo’s core features plus the Academy.</p>
        <ul aria-label="Feature status key" className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-700">
          <li className="inline-flex items-center gap-1.5"><Check size={17} className="text-brand-800" aria-hidden="true"/>Included</li>
          <li className="inline-flex items-center gap-1.5"><X size={17} className="text-ink-600" aria-hidden="true"/>Not included</li>
          <li className="inline-flex items-center gap-1.5"><FeatureMark status="planned"/><span>Not available yet</span></li>
        </ul>
        <p id="compare-plans-scroll-help" className="mt-3 text-sm text-ink-700 md:hidden">Swipe across to compare plans. Feature names stay in place.</p>
        <div tabIndex={0} role="region" aria-label="Feature comparison table" aria-describedby="compare-plans-scroll-help" className="relative mt-4 overflow-x-auto rounded-2xl border border-ink-200 bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800">
          <table className="w-full min-w-[39rem] table-fixed border-separate border-spacing-0 text-left text-sm leading-snug">
            <caption className="sr-only">In360View software features by plan</caption>
            <colgroup><col className="w-[9rem] sm:w-[15rem] lg:w-[36%]"/>{plans.map(plan=><col key={plan.name}/>)}</colgroup>
            <thead><tr>
              <th scope="col" className="sticky left-0 z-10 border-r border-white/20 bg-brand-900 px-3 py-4 text-white sm:px-5">Feature</th>
              {plans.map(plan=><th key={plan.name} scope="col" className="p-2 text-center" style={{background:plan.tint,color:plan.ink,borderTop:`3px solid ${plan.accent}`}}>{plan.name}</th>)}
            </tr></thead>
            {featureGroups.map(({title,rows,showLimits})=><tbody key={title}>
              <tr className="bg-brand-50 text-brand-900">
                <th scope="rowgroup" className="sticky left-0 z-[1] border-r border-ink-100 bg-brand-50 px-3 py-2.5 font-bold sm:px-5">{title}</th>
                <td colSpan={4}/>
              </tr>
              {showLimits && <>
                <tr><th scope="row" className="sticky left-0 z-[1] border-b border-r border-ink-100 bg-white px-3 py-3 sm:px-5">People, including owner</th>{plans.map(plan=><td key={plan.name} className="border-b border-ink-100 p-2 text-center font-semibold">{plan.people}</td>)}</tr>
                <tr><th scope="row" className="sticky left-0 z-[1] border-b border-r border-ink-100 bg-white px-3 py-3 sm:px-5">Active properties</th>{plans.map(plan=><td key={plan.name} className="border-b border-ink-100 p-2 text-center font-semibold">{plan.properties}</td>)}</tr>
              </>}
              {rows.map(row=><tr key={row[0]}>
                <th scope="row" className="sticky left-0 z-[1] border-b border-r border-ink-100 bg-white px-3 py-3 font-medium text-ink-800 sm:px-5">{row[0]}</th>
                {plans.map(plan=><td key={plan.name} className="border-b border-ink-100 p-2 text-center align-middle"><FeatureMark status={row[planCell[plan.name]]}/></td>)}
              </tr>)}
            </tbody>)}
          </table>
        </div>
      </section>
      <aside className="mt-9 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink-200 bg-white p-5 sm:p-6" aria-labelledby="sample-reports-title">
        <div><h2 id="sample-reports-title" className="text-lg font-bold">See what your clients would receive</h2><p className="mt-1 text-sm text-ink-700">Browse fictional example reports before you decide.</p></div>
        <Link className={secondary} href="/sample-reports">See sample reports</Link>
      </aside>
    </main>
    <footer className="border-t border-ink-100 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-2 px-5 py-7 text-sm text-ink-700">
        <Link href="/" className="underline underline-offset-4">In360View</Link>
        <Link href="/prices" className="underline underline-offset-4">Inspection service prices</Link>
        <Link href="/privacy" className="underline underline-offset-4">Privacy notice</Link>
        <Link href="/software-terms" className="underline underline-offset-4">Software &amp; beta information</Link>
        <Link href="/faq" className="underline underline-offset-4">Software FAQ</Link>
        <Link href="/branded-reports" className="underline underline-offset-4">Branded reports</Link>
      </div>
    </footer>
  </div>;
}
