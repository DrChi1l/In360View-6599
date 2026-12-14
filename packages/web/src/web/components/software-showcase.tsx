import { ArrowRight, Camera, Check, ClipboardList, FileText, FolderOpen, Laptop, Smartphone, WifiOff } from "lucide-react";
import { Link } from "wouter";
import { Logo } from "./logo";

const files = [
  { title: "Inventory & Check-In", place: "Example Court · Flat 2", status: "Ready for review", tone: "bg-indigo-50 text-indigo-900" },
  { title: "Mid-Term Inspection", place: "Sample Mews · Flat 4", status: "Draft", tone: "bg-amber-50 text-amber-900" },
  { title: "Check-Out", place: "Demo House · Flat 1", status: "Finalised", tone: "bg-emerald-50 text-emerald-900" },
];

function WorkspaceIllustration() {
  return <div aria-hidden="true" className="w-full max-w-[35rem] overflow-hidden rounded-xl border border-white/50 bg-white text-ink-900 shadow-[0_24px_60px_-26px_#100940]">
    <div className="flex h-9 items-center gap-1.5 border-b border-ink-100 bg-slate-50 px-3">
      <i className="size-2 rounded-full bg-rose-300"/><i className="size-2 rounded-full bg-amber-300"/><i className="size-2 rounded-full bg-emerald-300"/>
      <span className="ml-2 truncate text-[10px] font-medium text-slate-600">in360view.co.uk</span>
    </div>
    <div className="grid min-w-0 grid-cols-1 text-xs sm:grid-cols-[8rem_minmax(0,1fr)]">
      <div className="hidden border-r border-ink-100 bg-slate-50/60 p-3 sm:block">
        <Logo size={17}/>
        <div className="mt-6 grid gap-2 text-[11px]">
          <div className="flex items-center gap-2 rounded-lg px-2 py-2 text-slate-600"><FolderOpen size={13}/>Properties</div>
          <div className="flex items-center gap-2 rounded-lg bg-brand-100 px-2 py-2 font-semibold text-brand-900"><ClipboardList size={13}/>Reports</div>
        </div>
      </div>
      <div className="min-w-0 px-3 py-4 sm:p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-brand-800">Workspace</p>
        <p className="mt-1 text-xl font-bold tracking-tight">Reports</p>
        <p className="mt-1 text-[11px] text-slate-600">Track each inspection through to delivery.</p>
        <div className="mt-4 divide-y divide-ink-100 overflow-hidden rounded-lg border border-ink-100">
          {files.map(({title,place,status,tone})=><div key={title} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2.5 py-2.5 sm:px-3">
            <div className="flex min-w-0 items-center gap-2">
              <FileText className="hidden size-4 shrink-0 text-brand-800 sm:block"/>
              <div><p className="font-semibold leading-tight">{title}</p><p className="mt-1 text-[10px] text-slate-600">{place}</p></div>
            </div>
            <span className={`rounded-md px-1.5 py-1 text-[10px] font-semibold leading-tight ${tone}`}>{status}</span>
          </div>)}
        </div>
      </div>
    </div>
  </div>;
}

function PhoneIllustration() {
  return <div aria-hidden="true" className="w-full max-w-[15rem] rounded-[1.85rem] border-[5px] border-slate-950 bg-white p-1 text-left text-ink-900 shadow-[0_24px_60px_-28px_#100940]">
    <div className="overflow-hidden rounded-[1.35rem] border border-slate-100">
      <div className="flex items-center justify-between gap-1 border-b border-ink-100 px-3 py-2.5">
        <Logo size={16}/><span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-1 text-[10px] font-semibold text-indigo-900"><WifiOff size={10}/>Offline</span>
      </div>
      <div className="px-3 py-3">
        <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-brand-800">Example Court · Flat 2</p>
        <p className="mt-0.5 text-lg font-bold leading-snug">Kitchen</p>
        {/* From the approved, fictional public check-in sample. */}
        <img src="/images/software-kitchen.webp" alt="" width="550" height="365" loading="lazy" decoding="async" className="mt-2 h-20 w-full rounded-lg object-cover"/>
        <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold"><Camera size={12} className="text-brand-800"/>Cabinet fronts</div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
          <div className="rounded-md border border-ink-100 px-2 py-1.5"><span className="block text-slate-600">Condition</span><strong>Good</strong></div>
          <div className="rounded-md border border-ink-100 px-2 py-1.5"><span className="block text-slate-600">Cleanliness</span><strong>Clean</strong></div>
        </div>
        <p className="mt-2 text-[10px] leading-snug text-slate-600">Visible cabinet fronts were clean at check-in.</p>
        <p className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-emerald-800"><Check size={12}/>Saved on this phone</p>
      </div>
    </div>
  </div>;
}

export function SoftwareShowcase() {
  const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800";
  return <section id="software" aria-labelledby="software-showcase-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-11 sm:pt-16">
    <div className="max-w-2xl">
      <p className="text-xs font-bold uppercase tracking-[.16em] text-brand-800">In360View software</p>
      <h2 id="software-showcase-title" className="mt-2 text-3xl font-bold tracking-tight text-brand-900 sm:text-[2.5rem] sm:leading-tight">On site. Back at your desk.</h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-700 sm:text-base">Record the inspection on your phone, then pick it up in the web workspace once you’ve synced.</p>
    </div>
    <div className="mt-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <article className="min-w-0 overflow-hidden rounded-2xl border border-brand-100 bg-white">
        <div data-device-preview="web" className="grid min-h-[19.5rem] place-items-center lg:min-h-[24.5rem] bg-[radial-gradient(ellipse_at_20%_15%,#e1e6ff,transparent_65%),linear-gradient(145deg,#eef0ff,#cfd5f1)] p-3 sm:p-6">
          <WorkspaceIllustration/>
        </div>
        <div className="p-5 sm:p-6">
          <h3 className="flex items-center gap-2 text-lg font-bold text-brand-900"><Laptop size={20} aria-hidden="true"/>Web workspace</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-700">Manage properties and reports, review tenant feedback on check-ins and check-outs, and send the finished, branded PDF.</p>
        </div>
      </article>
      <article className="min-w-0 overflow-hidden rounded-2xl border border-brand-100 bg-white">
        <div data-device-preview="phone" className="grid min-h-[19.5rem] place-items-center lg:min-h-[24.5rem] bg-[radial-gradient(ellipse_at_75%_15%,#e8f7f5,transparent_60%),linear-gradient(145deg,#e5ecee,#cfdfec)] p-3 sm:p-4">
          <PhoneIllustration/>
        </div>
        <div className="p-5 sm:p-6">
          <h3 className="flex items-center gap-2 text-lg font-bold text-brand-900"><Smartphone size={20} aria-hidden="true"/>iPhone &amp; Android app</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-700">Take room photos and record condition, cleanliness and notes. Start an offline report when signal is poor and sync it later.</p>
        </div>
      </article>
    </div>
    <p className="mt-3 text-xs text-ink-600">Illustrative screens using fictional inspection data.</p>
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <Link href="/software-pricing" className={`${action} bg-brand-800 text-white hover:bg-brand-900`}>See software plans <ArrowRight size={16} aria-hidden="true"/></Link>
      <Link href="/sample-reports" className={`${action} border border-ink-200 bg-white text-brand-900 hover:bg-brand-50`}>View example reports</Link>
    </div>
  </section>;
}
