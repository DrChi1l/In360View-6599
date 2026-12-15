import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Link } from "wouter";
import { Logo } from "../components/logo";
import { usePublicSeo } from "../lib/public-seo";
import { softwarePrice, softwarePricing } from "../lib/software-pricing";

const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-5 text-sm font-bold text-white hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800";
const secondary = "inline-flex min-h-12 items-center justify-center rounded-xl border border-ink-200 bg-white px-5 text-sm font-semibold text-brand-800 hover:border-brand-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800";

const plans = [{"name":"Solo","price":24,"people":1,"properties":50,"accent":"#F8C050","ink":"#705000","tint":"#FFF6DD","description":"For independent clerks","cta":"Join the waitlist","features":["Mobile app and web workspace","Branded reports and tenant review","Optional extra property blocks"]},{"name":"Duo","price":39,"people":2,"properties":100,"accent":"#D81858","ink":"#8A1740","tint":"#FFF0F5","description":"Planned for two-person businesses","cta":"Ask about Duo","features":["Shared workspace","Separate logins","Core reporting tools"]},{"name":"Team","price":49,"people":3,"properties":100,"accent":"#00A8D0","ink":"#006575","tint":"#E8F8FB","description":"Planned small-team pilot","cta":"Ask about Team","features":["Shared workspace","Invite and assign clerks","Core reporting tools"]},{"name":"Pro","price":99,"people":10,"properties":500,"accent":"#12065C","ink":"#12065C","tint":"#F0EEFB","description":"Planned for larger teams","cta":"Ask about Pro","features":["Shared workspace","Invite and assign clerks","Core reporting tools"]}] as const;

const workflowBenefits = [
  {
    "title": "On site",
    "items": [
      "Create inventory-only, check-in, check-out and mid-term inspection reports.",
      "Record condition, cleanliness, notes and photo evidence room by room.",
      "Log keys, meter readings and alarm checks alongside the inspection.",
      "Work offline in supported mobile workflows and sync when you’re back online."
    ]
  },
  {
    "title": "Back at your desk",
    "items": [
      "Keep reports organised by property and tenancy.",
      "Compare a check-out with the earlier check-in when a linked report is available.",
      "Preview and download PDFs carrying your business logo.",
      "Download a separate audit trail without changing the report PDF."
    ]
  },
  {
    "title": "With tenants and clients",
    "items": [
      "Invite tenants to review check-ins and check-outs via a private link.",
      "Collect tenant comments, extra photos and signatures online.",
      "Review tenant observations before finalising the report.",
      "Share the finished PDF with the people who need it."
    ]
  }
] as const;

function Benefits({ items }: { items: readonly string[] }) {
  return <ul className="mt-5 space-y-3 text-sm leading-relaxed text-ink-700">
    {items.map(item => <li key={item} className="flex items-start gap-2.5"><Check size={17} className="mt-0.5 shrink-0 text-brand-800" aria-hidden="true"/><span>{item}</span></li>)}
  </ul>;
}

export default function SoftwarePricing() {
  const [billing, setBilling] = useState<"monthly" | "yearly">("monthly");
  const yearly = billing === "yearly";
  const period = yearly ? "year" : "month";
  const amount = (monthly: number) => softwarePrice(monthly, billing);
  usePublicSeo(
    "Inventory software pricing for UK clerks | In360View",
    "Explore the planned In360View monthly subscription for independent inventory clerks and the Founding 50 early-access offer. No per-report fees or commission.",
    "/software-pricing",
  );
  return <div className="min-h-screen bg-white text-ink-900">
    <header className="border-b border-ink-100 bg-white">
      <div className="mx-auto flex min-h-[74px] max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3">
        <Link href="/" aria-label="In360View home"><Logo size={25}/></Link>
        <Link href="/prices" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-800 underline decoration-brand-200 underline-offset-4">Inspection prices</Link>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
      <section aria-labelledby="software-pricing-title" className="mx-auto max-w-3xl text-center">
        <p className="text-xs font-bold uppercase tracking-[.17em] text-brand-800">Software pricing · UK</p>
        <h1 id="software-pricing-title" className="mt-3 text-[clamp(2.2rem,6vw,3.8rem)] font-extrabold leading-[1.08] tracking-tight">One monthly price. Your work stays yours.</h1>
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
        <p className="text-sm text-ink-700">Pay for the year upfront and save the equivalent of two monthly payments.</p>
      </div>
      <section aria-label="Software plans" className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map(plan=><article key={plan.name} className="flex min-w-0 flex-col rounded-2xl border border-ink-200 bg-white px-5 pb-5 pt-4 shadow-sm" style={{borderTop:`4px solid ${plan.accent}`}}>
          <h2 className="text-xl font-extrabold" style={{color:plan.ink}}>{plan.name}</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-700">{plan.description}</p>
          <p className="mt-4 text-3xl font-extrabold text-brand-900">£{amount(plan.price)}<span className="text-sm font-semibold"> / {period}</span></p>
          <p className="mt-1 text-xs text-ink-700">{yearly?`or £${plan.price} monthly`:`or £${softwarePrice(plan.price,"yearly")} annually upfront`}</p>
          <div className="mt-4 flex-1 rounded-xl px-3 pb-4 pt-px" style={{background:plan.tint}}><Benefits items={[plan.people===1?"1 clerk account":`Up to ${plan.people} people, including the owner`,`Up to ${plan.properties} active properties`,...plan.features]}/></div>
          <a className={`${plan.name==="Solo"?primary:secondary} mt-4`} href={plan.name==="Solo"?softwarePricing.waitlistHref:`mailto:in360view@outlook.com?subject=In360View%20${plan.name}`}>{plan.cta}</a>
        </article>)}
      </section>
      <aside aria-label="Founding 50 offer" className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-200 bg-brand-50 p-5">
        <div className="max-w-xl"><h2 className="text-lg font-bold text-brand-900">Founding 50</h2><p className="mt-1 text-sm text-ink-700">The first 50 confirmed UK signups get one month free, then £19/month or £190 upfront for the first paid year if they subscribe. Includes 50 active properties and the Academy. No card to join or automatic renewal from the free month.</p></div>
        <a className={primary} href={softwarePricing.waitlistHref}>Join the Founding 50 waitlist <ArrowRight size={16} aria-hidden="true"/></a>
      </aside>
      <p className="mt-5 max-w-3xl text-sm leading-relaxed text-ink-700">These are planned prices. Joining the waitlist doesn’t start a subscription. We’ll confirm the total price, including any applicable VAT, and the terms before you decide whether to pay.</p>
      <p className="mt-2 max-w-3xl text-xs leading-relaxed text-ink-700">Price reference for one clerk and 100 property slots: our planned Solo price is £34 monthly or £340 yearly for 100 active properties. <a className="underline underline-offset-2" href="https://inventorybase.co.uk/pricing/">InventoryBase lists Solo</a> at £35 monthly or £350 yearly, excluding UK VAT (checked 15 December 2026). This compares price and allowance, not feature parity or final VAT-inclusive totals.</p>
      <section id="compare-plans" className="mt-12 scroll-mt-6" aria-labelledby="workflow-benefits-title">
        <h2 id="workflow-benefits-title" className="text-3xl font-bold tracking-tight">Compare software plans</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-700">Duo, Team and Pro are planned, not available to buy today. Founding 50 follows Solo’s core feature set and includes the Academy.</p>
        <div className="mt-5 overflow-hidden rounded-2xl border border-ink-200 bg-white">
          <table className="w-full table-fixed border-collapse text-left text-[10px] leading-snug sm:text-sm">
            <caption className="sr-only">In360View software features by plan</caption>
            <colgroup><col className="w-[37%] sm:w-[48%]"/>{plans.map(plan=><col key={plan.name}/>)}</colgroup>
            <thead><tr><th scope="col" className="bg-brand-900 px-2 py-4 text-white sm:px-5">Feature</th>{plans.map(plan=><th key={plan.name} scope="col" className="p-1 text-center" style={{background:plan.tint,color:plan.ink,borderTop:`3px solid ${plan.accent}`}}>{plan.name}</th>)}</tr></thead>
            <tbody>
              <tr className="border-b border-ink-100"><th scope="row" className="px-2 py-3 sm:px-5">Clerk accounts</th>{plans.map(plan=><td key={plan.name} className="p-1 text-center">{plan.people}</td>)}</tr>
              <tr className="border-b border-ink-100"><th scope="row" className="px-2 py-3 sm:px-5">Active properties included</th>{plans.map(plan=><td key={plan.name} className="p-1 text-center">{plan.properties}</td>)}</tr>
              <tr className="border-b border-ink-100"><th scope="row" className="px-2 py-3 sm:px-5">Shared workspace and inspection assignments</th>{plans.map(plan=><td key={plan.name} className="p-1 text-center">{plan.name==="Solo"?"—":"Planned"}</td>)}</tr>
            </tbody>
            {workflowBenefits.map(({title,items})=><tbody key={title}>
              <tr className="bg-brand-50 text-brand-900"><th scope="rowgroup" colSpan={5} className="px-2 py-2.5 font-bold sm:px-5">{title}</th></tr>
              {items.map((item,index)=><tr key={item} className={index%2?"bg-canvas":""}>
                <th scope="row" className="px-2 py-3 font-medium text-ink-800 sm:px-5">{item.replace(/\.$/,"")}</th>
                {plans.map(plan=><td key={plan.name} className="p-1 text-center text-ink-700">{plan.name==="Solo"?<><Check className="mx-auto" style={{color:plan.ink}} size={16} aria-hidden="true"/><span className="sr-only">Included</span></>:"Planned"}</td>)}
              </tr>)}
            </tbody>)}
          </table>
        </div>
      </section>
      <section id="property-allowance" className="mt-9 scroll-mt-6 rounded-2xl border border-ink-200 bg-white p-5 sm:p-7" aria-labelledby="property-allowance-title">
        <h2 id="property-allowance-title" className="text-2xl font-bold">Optional add-on: extra properties</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-700">Solo and Founding 50 include up to {softwarePricing.includedProperties} active properties. Each extra block of {softwarePricing.extraPropertyBlock} for these two plans is planned at £{amount(softwarePricing.extraBlockMonthly)} more per {period}. Multiple reports for the same property still use just one slot.</p>
        <table className="mt-5 w-full max-w-xl border-collapse text-left text-sm">
          <caption className="sr-only">Planned {billing} subscription prices by active property allowance</caption>
          <thead className="border-b border-ink-200 bg-brand-50 text-brand-900">
            <tr><th scope="col" className="p-2 sm:p-3">Active properties</th><th scope="col" className="p-2 sm:p-3">Solo</th><th scope="col" className="p-2 sm:p-3">Founding 50*</th></tr>
          </thead>
          <tbody>{Array.from({ length: softwarePricing.publishedExtraBlocks + 1 }, (_, blocks) => {
            const count = softwarePricing.includedProperties + blocks * softwarePricing.extraPropertyBlock;
            const extra = blocks * softwarePricing.extraBlockMonthly;
            return <tr key={count} className="border-b border-ink-100">
              <th scope="row" className="p-2 font-semibold sm:p-3">Up to {count}</th>
              <td className="p-2 sm:p-3">£{amount(softwarePricing.soloMonthly + extra)}</td>
              <td className="p-2 sm:p-3">£{amount(softwarePricing.foundingMonthly + extra)}</td>
            </tr>;
          })}</tbody>
        </table>
        <p className="mt-3 max-w-2xl text-xs leading-relaxed text-ink-700">Prices shown per {period}. *Founding 50 prices apply to the first paid year if you choose to subscribe after your free month. Need more than {softwarePricing.includedProperties + softwarePricing.publishedExtraBlocks * softwarePricing.extraPropertyBlock}? <Link href="/contact" className="font-semibold text-brand-800 underline underline-offset-4">Talk to us</Link>.</p>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-700">The planned allowance applies to active properties only. Archiving a property would free a slot without deleting its past reports. Property limits and paid upgrades are not live yet.</p>
      </section>
      <aside className="mt-9 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink-200 bg-white p-5 sm:p-6" aria-labelledby="sample-reports-title">
        <div><h2 id="sample-reports-title" className="text-lg font-bold">See what your clients would receive</h2><p className="mt-1 text-sm text-ink-700">Browse fictional example reports before you decide.</p></div>
        <Link className={secondary} href="/sample-reports">See sample reports</Link>
      </aside>
    </main>
    <footer className="border-t border-ink-100 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-2 px-5 py-7 text-sm text-ink-700">
        <Link href="/" className="underline underline-offset-4">In360View</Link>
        <Link href="/prices" className="underline underline-offset-4">Book an inspection service</Link>
        <Link href="/privacy" className="underline underline-offset-4">Privacy notice</Link>
      </div>
    </footer>
  </div>;
}
