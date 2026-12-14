import { useState } from "react";
import { ArrowRight, Check, Clock3, FileText, Laptop, Smartphone, WifiOff } from "lucide-react";
import { Link } from "wouter";
import { Logo } from "./logo";

const modeCopy = {
  web: {
    kicker: "AT YOUR DESK",
    title: "Review and issue the report",
    description: "Review tenant feedback and send a branded PDF.",
  },
  phone: {
    kicker: "AT THE PROPERTY",
    title: "Record the inspection on site",
    description: "Capture photos, condition and notes offline. Sync when you’re back online.",
  },
} as const;

const evidenceImage = "/images/software-kitchen.webp";
const panelSurface = "overflow-hidden rounded-xl border border-white/10 bg-white text-slate-900 shadow-[0_12px_32px_#0003]";

function ReportPreview() {
  return <div className={`mx-auto w-full max-w-[43rem] ${panelSurface}`}>
    <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
      <Logo size={20}/>
      <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-600">Workspace</span>
    </div>
    <div className="p-4 sm:p-6">
      <p className="text-xs text-slate-600">Reports / CI-DEMO-001</p>
      <p className="mt-1.5 text-[1.3rem] font-bold leading-tight tracking-tight sm:text-[1.7rem]">Inventory &amp; Check-In</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-sm text-slate-600">Example Court, Flat 2</p>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900"><Clock3 size={13} aria-hidden="true"/>Awaiting tenant review</span>
      </div>
      <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <img src={evidenceImage} width="550" height="365" alt="Fictional example kitchen with pale cabinet fronts" loading="lazy" decoding="async" className="h-28 w-full object-cover sm:h-full sm:min-h-32"/>
        <div className="p-3.5 sm:p-4">
          <p className="text-xs font-medium text-slate-600">Kitchen</p>
          <p className="mt-1 text-sm font-semibold">Cabinet fronts</p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">Visible cabinet fronts were clean at check-in.</p>
          <p className="mt-2.5 text-xs font-semibold text-brand-800">Good condition · Clean</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600 sm:mt-5">
        <span className="flex items-center gap-1.5 font-semibold text-emerald-800"><Check size={14} aria-hidden="true"/>Inspection complete</span>
        <span className="flex items-center gap-1.5"><FileText size={14} aria-hidden="true"/>Final PDF after review and signing</span>
      </div>
    </div>
  </div>;
}

function MobilePreview() {
  return <div className={`mx-auto w-full max-w-[20rem] ${panelSurface}`}>
    <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
      <Logo size={20}/>
      <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-800"><WifiOff size={13} aria-hidden="true"/>Offline</span>
    </div>
    <div className="p-4">
      <p className="text-xs text-slate-600">Example Court, Flat 2 / Kitchen</p>
      <p className="mt-1 text-lg font-bold tracking-tight">Assess photo</p>
      <img src={evidenceImage} width="550" height="365" alt="Fictional example kitchen with pale cabinet fronts" loading="lazy" decoding="async" className="mt-2.5 h-28 w-full rounded-lg object-cover"/>
      <dl className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
        <div className="col-span-2"><dt className="text-slate-600">Location</dt><dd className="mt-0.5 font-semibold">Kitchen · Cabinet fronts</dd></div>
        <div className="rounded-md border border-slate-200 px-2.5 py-2"><dt className="text-slate-600">Condition</dt><dd className="font-semibold">Good</dd></div>
        <div className="rounded-md border border-slate-200 px-2.5 py-2"><dt className="text-slate-600">Cleanliness</dt><dd className="font-semibold">Clean</dd></div>
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-slate-700">Visible cabinet fronts were clean at check-in.</p>
      <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-800"><Check size={14} aria-hidden="true"/>Saved on this phone</p>
    </div>
  </div>;
}

export function SoftwareShowcase() {
  const [view, setView] = useState<keyof typeof modeCopy>("web");
  const selected = modeCopy[view];
  return <section id="software" aria-labelledby="software-showcase-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-11 sm:pt-16">
    <div className="rounded-2xl border border-slate-200 bg-white">
      <div className="px-5 pb-5 pt-7 sm:px-8 sm:pb-6 sm:pt-9 lg:px-10">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-800">In360View software</p>
        <h2 id="software-showcase-title" className="mt-2 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-brand-900 sm:text-[2.4rem]">From first photo to final report.</h2>
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">See the same inspection on the phone app and in the web workspace.</p>
        <fieldset className="mt-5 flex flex-wrap gap-2">
          <legend className="sr-only">Choose a product view</legend>
          {([["web","Web workspace",Laptop],["phone","Phone app",Smartphone]] as const).map(([value,label,Icon])=>
            <label key={value} className="relative cursor-pointer">
              <input type="radio" name="software-device" value={value} checked={view===value} onChange={()=>setView(value)} className="peer sr-only"/>
              <span className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:border-brand-800 peer-checked:border-brand-800 peer-checked:bg-brand-800 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-800">
                <Icon size={16} aria-hidden="true"/>{label}
              </span>
            </label>
          )}
        </fieldset>
      </div>
      <div aria-label={selected.title} className="grid items-center gap-5 bg-[#16132b] px-4 py-6 sm:px-8 sm:py-8 lg:min-h-[28rem] lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-9 lg:px-10">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[.12em] text-[#c0c5ee]">{selected.kicker}</p>
          <h3 className="mt-2 text-xl font-semibold leading-snug text-white sm:text-2xl">{selected.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">{selected.description}</p>
          {view==="phone" && <p className="mt-3 text-xs font-medium text-[#d8dcf6]">iPhone and Android</p>}
        </div>
        {view==="web" ? <ReportPreview/> : <MobilePreview/>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 px-5 py-4 sm:px-8 lg:px-10">
        <p className="text-xs text-slate-600">Product walkthrough · Fictional inspection</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-brand-800">
          <Link href="/sample-reports" className="inline-flex min-h-11 items-center hover:underline">View example reports</Link>
          <Link href="/software-pricing" className="inline-flex min-h-11 items-center gap-1.5 hover:underline">See software plans <ArrowRight size={15} aria-hidden="true"/></Link>
        </div>
      </div>
    </div>
  </section>;
}
