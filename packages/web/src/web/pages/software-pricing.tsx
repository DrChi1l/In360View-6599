import { useState } from "react";
import { ArrowRight, Check, ClipboardCheck, Users } from "lucide-react";
import { Link } from "wouter";
import { Logo } from "../components/logo";
import { usePublicSeo } from "../lib/public-seo";
import { softwarePrice, softwarePricing } from "../lib/software-pricing";

const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-5 text-sm font-bold text-white hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800";
const secondary = "inline-flex min-h-12 items-center justify-center rounded-xl border border-ink-200 bg-white px-5 text-sm font-semibold text-brand-800 hover:border-brand-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800";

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
      <section aria-label="Software plans" className="mt-7 grid gap-5 md:grid-cols-3">
        <article className="flex flex-col rounded-2xl border-2 border-brand-800 bg-brand-50 p-5 shadow-md sm:p-7">
          <span className="w-fit rounded-full bg-brand-800 px-3 py-1.5 text-xs font-bold text-white">First 50 confirmed signups</span>
          <h2 className="mt-5 text-2xl font-bold">Founding 50</h2>
          <p className="mt-3 text-4xl font-extrabold text-brand-900">£{amount(softwarePricing.foundingMonthly)}<span className="text-sm font-semibold"> / {period}</span></p>
          <p className="mt-2 text-sm font-semibold text-brand-800">First month free, then the founding rate for your first year if you subscribe.</p>
          <Benefits items={[`Up to ${softwarePricing.includedProperties} active properties included`, "In360View Academy included at no extra cost", "No card to join and no automatic renewal from the free month"]}/>
          <div className="mt-auto pt-7"><a className={primary} href={softwarePricing.waitlistHref}>Join the Founding 50 waitlist <ArrowRight size={16} aria-hidden="true"/></a></div>
        </article>
        <article className="flex flex-col rounded-2xl border border-ink-200 bg-white p-5 sm:p-7">
          <span className="grid size-9 place-items-center rounded-lg bg-brand-50 text-brand-800"><ClipboardCheck size={19} aria-hidden="true"/></span>
          <h2 className="mt-4 text-2xl font-bold">Solo</h2>
          <p className="mt-3 text-4xl font-extrabold text-brand-900">£{amount(softwarePricing.soloMonthly)}<span className="text-sm font-semibold"> / {period}</span></p>
          <p className="mt-2 text-sm text-ink-700">Planned standard launch price for independent inventory clerks.</p>
          <p className="mt-5 text-sm font-semibold text-ink-900">One clerk account on web and supported mobile apps.</p>
          <p className="mt-2 text-sm text-ink-700">Up to {softwarePricing.includedProperties} active properties included. Scale to 100 for £{amount(softwarePricing.soloMonthly + 2 * softwarePricing.extraBlockMonthly)} / {period}.</p>
          <div className="mt-auto pt-7"><a className={secondary} href={softwarePricing.waitlistHref}>Join the software waitlist</a></div>
        </article>
        <article className="flex flex-col rounded-2xl border border-ink-200 bg-white p-5 shadow-sm sm:p-7">
          <span className="grid size-9 place-items-center rounded-lg bg-brand-50 text-brand-800"><Users size={19} aria-hidden="true"/></span>
          <h2 className="mt-4 text-2xl font-bold">Team</h2>
          <p className="mt-3 text-4xl font-extrabold text-brand-900">£{amount(softwarePricing.teamMonthly)}<span className="text-sm font-semibold"> / {period}</span></p>
          <p className="mt-2 text-sm font-semibold text-brand-800">Planned Team pilot</p>
          <Benefits items={[
            `One shared workspace for up to ${softwarePricing.teamMembers} people, including the owner`,
            `Up to ${softwarePricing.teamIncludedProperties} active properties across the workspace`,
            "Invite colleagues and assign inspections without sharing a login",
          ]}/>
          <div className="mt-auto pt-7"><a className={secondary} href="mailto:in360view@outlook.com?subject=In360View%20Team%20pilot">Ask about the Team pilot</a></div>
        </article>
      </section>
      <p className="mt-5 max-w-3xl text-sm leading-relaxed text-ink-700">These are planned prices. Joining the waitlist doesn’t start a subscription. We’ll confirm the total price, including any applicable VAT, and the terms before you decide whether to pay.</p>
      <p className="mt-2 max-w-3xl text-xs leading-relaxed text-ink-700">Price reference for one clerk and 100 property slots: our planned Solo price is £34 monthly or £340 yearly for 100 active properties. <a className="underline underline-offset-2" href="https://inventorybase.co.uk/pricing/">InventoryBase lists Solo</a> at £35 monthly or £350 yearly, excluding UK VAT (checked 15 December 2026). This compares price and allowance, not feature parity or final VAT-inclusive totals.</p>
      <section id="property-allowance" className="mt-9 scroll-mt-6 rounded-2xl border border-ink-200 bg-white p-5 sm:p-7" aria-labelledby="property-allowance-title">
        <h2 id="property-allowance-title" className="text-2xl font-bold">Room for more properties</h2>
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
      <section id="compare-plans" className="mt-12 scroll-mt-6" aria-labelledby="workflow-benefits-title">
        <h2 id="workflow-benefits-title" className="text-3xl font-bold tracking-tight">Compare software plans</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-700">Compare the launch plans below. The Team workspace and its shared tools are planned for the pilot, not available to buy today.</p>
        <div className="mt-5 overflow-hidden rounded-2xl border border-ink-200 bg-white">
          <table className="w-full table-fixed border-collapse text-left text-[11px] leading-snug sm:text-sm">
            <caption className="sr-only">In360View software features by plan</caption>
            <colgroup><col className="w-[44%] sm:w-[52%]"/><col/><col/><col/></colgroup>
            <thead className="bg-brand-900 text-white">
              <tr><th scope="col" className="px-2 py-4 sm:px-5">Feature</th><th scope="col" className="p-1 text-center">Founding 50</th><th scope="col" className="p-1 text-center">Solo</th><th scope="col" className="p-1 text-center">Team pilot</th></tr>
            </thead>
            <tbody>
              <tr className="border-b border-ink-100"><th scope="row" className="px-2 py-3 font-semibold sm:px-5">Clerk accounts</th><td className="p-1 text-center">1</td><td className="p-1 text-center">1</td><td className="p-1 text-center">Up to {softwarePricing.teamMembers}</td></tr>
              <tr className="border-b border-ink-100"><th scope="row" className="px-2 py-3 font-semibold sm:px-5">Active properties included</th><td className="p-1 text-center">{softwarePricing.includedProperties}</td><td className="p-1 text-center">{softwarePricing.includedProperties}</td><td className="p-1 text-center">{softwarePricing.teamIncludedProperties}</td></tr>
              <tr className="border-b border-ink-100"><th scope="row" className="px-2 py-3 font-semibold sm:px-5">Academy included</th><td className="p-1 text-center">Included</td><td className="p-1 text-center">—</td><td className="p-1 text-center">—</td></tr>
              <tr className="border-b border-ink-100"><th scope="row" className="px-2 py-3 font-semibold sm:px-5">Shared workspace and inspection assignments</th><td className="p-1 text-center">—</td><td className="p-1 text-center">—</td><td className="p-1 text-center">Planned</td></tr>
            </tbody>
            {workflowBenefits.map(({title,items})=><tbody key={title}>
              <tr className="bg-brand-50 text-brand-900"><th scope="rowgroup" colSpan={4} className="px-2 py-2.5 font-bold sm:px-5">{title}</th></tr>
              {items.map((item,index)=><tr key={item} className={index%2?"bg-canvas":""}>
                <th scope="row" className="px-2 py-3 font-medium text-ink-800 sm:px-5">{item.replace(/\.$/,"")}</th>
                {[0,1].map(n=><td className="p-1 text-center" key={n}><Check className="mx-auto text-brand-800" size={16} aria-hidden="true"/><span className="sr-only">Included</span></td>)}
                <td className="p-1 text-center text-ink-700">Planned</td>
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
        <Link href="/prices" className="underline underline-offset-4">Book an inspection service</Link>
        <Link href="/privacy" className="underline underline-offset-4">Privacy notice</Link>
      </div>
    </footer>
  </div>;
}
