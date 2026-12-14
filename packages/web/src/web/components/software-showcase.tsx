import { useState } from "react";
import {
  ArrowRight, Box, Building2, CalendarDays, Camera, Check, ChevronRight,
  CircleCheck, ClipboardList, FileText, House, Images, Laptop, Plus,
  Search, ShieldCheck, Smartphone, Sparkles, UsersRound,
} from "lucide-react";
import { Link } from "wouter";
import { Logo } from "./logo";

const workload = [
  { label: "Properties", webLabel: "Active properties", value: 8, Icon: Building2 },
  { label: "Draft reports", webLabel: "Draft inspections", value: 4, Icon: FileText },
  { label: "Signed", webLabel: "Signed reports", value: 3, Icon: ShieldCheck },
  { label: "Completed", webLabel: "Photos captured", value: 5, webValue: 132, Icon: CircleCheck },
];

const recent = [
  { property: "Example Court, Flat 2", ref: "CI-DEMO-001", kind: "Check-in", rooms: "3/5 rooms", status: "Draft" },
  { property: "Willow Mews, Flat 4", ref: "MT-DEMO-002", kind: "Mid-term", rooms: "6/6 rooms", status: "Completed" },
  { property: "Sample House, Flat 1", ref: "CO-DEMO-003", kind: "Check-out", rooms: "5/5 rooms", status: "Signed" },
] as const;

const sideNav = [
  { name: "Home", Icon: House }, { name: "Properties", Icon: Building2 },
  { name: "Inspection diary", Icon: CalendarDays }, { name: "Reports", Icon: ClipboardList },
  { name: "Search", Icon: Search }, { name: "Clients", Icon: UsersRound },
];

function RecentCards() {
  const tones = { Draft: "bg-amber-50 text-amber-900", Completed: "bg-blue-50 text-blue-900", Signed: "bg-emerald-50 text-emerald-900" };
  return <div className="grid gap-2.5">
    {recent.slice(0,2).map(row => <div key={row.ref} className="min-w-0 rounded-lg border border-slate-200 bg-white p-2.5 sm:p-3">
      <div className="flex flex-wrap items-start justify-between gap-1.5">
        <p className="min-w-0 text-xs font-bold leading-relaxed text-slate-900">{row.property}</p>
        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${tones[row.status]}`}>{row.status}</span>
      </div>
      <p className="mt-1 text-[11px] text-slate-600">{row.kind} · {row.rooms}</p>
    </div>)}
  </div>;
}

function WebDashboard() {
  return <div className="mx-auto grid w-full max-w-[47rem] overflow-hidden rounded-xl border border-white/15 bg-[#f6f7fa] text-slate-900 shadow-2xl sm:grid-cols-[8rem_minmax(0,1fr)]">
    <div className="hidden border-r border-slate-200 bg-white px-2.5 py-4 sm:block">
      <div className="px-1"><Logo size={18}/></div>
      <p className="mb-3 mt-4 px-1.5 text-[8px] font-semibold uppercase tracking-[.16em] text-slate-500">Workspace</p>
      {sideNav.map(({name,Icon},index)=><div key={name} className={`mt-0.5 flex items-center gap-1.5 rounded-md px-1.5 py-2 text-[10px] font-medium ${index===0?"bg-brand-800 text-white":"text-slate-700"}`}><Icon size={12}/>{name}</div>)}
      <span className="mt-6 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-1 text-[10px] font-semibold text-emerald-800"><Check size={11}/>Synced</span>
    </div>
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-3.5 sm:px-4">
        <div><p className="text-sm font-bold">Inspection workspace</p><p className="mt-0.5 text-[10px] text-slate-600">Your inspections at a glance</p></div>
        <span className="inline-flex items-center gap-1 rounded-md bg-brand-800 px-2.5 py-1.5 text-[10px] font-semibold text-white"><Plus size={12}/>New property</span>
      </div>
      <div className="p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          {workload.map(({webLabel,value,webValue,Icon})=><div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-2" key={webLabel}>
            <span className="rounded-md bg-brand-50 p-1.5 text-brand-800"><Icon size={13}/></span>
            <div><p className="text-sm font-bold leading-none">{webValue ?? value}</p><p className="mt-1 text-[10px] leading-tight text-slate-600">{webLabel}</p></div>
          </div>)}
        </div>
        <p className="mb-2 mt-4 text-xs font-bold">Recent inspections</p>
        <RecentCards/>
        <p className="mb-2 mt-4 text-xs font-bold">Upcoming inspections</p>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">No upcoming inspections listed.</div>
      </div>
    </div>
  </div>;
}

function PhoneScreen({screen}:{screen:"dashboard"|"room"}) {
  const roomItems = [{title:"Walls",count:5},{title:"Ceiling",count:3},{title:"Floor / Floor covering",count:4},{title:"Doors & frames",count:2},{title:"Worktops",count:4}];
  return <div className="mx-auto w-full max-w-[21rem] overflow-hidden rounded-xl border border-white/15 bg-[#f6f7fa] text-slate-900 shadow-2xl">
    <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-3">
      <Logo size={20}/><span className="text-[9px] font-bold uppercase tracking-wider text-slate-600">Workspace</span>
    </div>
    {screen==="dashboard" ? <div className="p-3">
      <p className="text-lg font-bold leading-tight">Dashboard</p>
      <p className="mt-1 text-[11px] text-slate-600">Your inspections at a glance</p>
      <p className="mt-3 flex items-center justify-center gap-2 rounded-md bg-brand-800 px-2 py-2 text-xs font-bold text-white"><Plus size={15}/>Start an inspection</p>
      <div className="mt-2 flex items-center gap-2 rounded-md border border-slate-200 bg-white p-2 text-xs font-semibold text-brand-800"><Sparkles size={15}/>Open Guru assistant</div>
      <p className="mt-3 text-xs font-bold">Your workload</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {[workload[1]!,workload[3]!,workload[2]!,workload[0]!].map(({label,value,Icon})=><div key={label} className="min-w-0 rounded-md border border-slate-200 bg-white p-2">
          <Icon width={14} height={14} className="text-brand-800"/><p className="mt-1 text-base font-bold leading-none">{value}</p><p className="mt-1 text-[10px] text-slate-600">{label}</p>
        </div>)}
      </div>
      <p className="mb-2 mt-3 text-xs font-bold">Recent reports</p><RecentCards/>
    </div> : <div className="p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">Example Court, Flat 2 / Kitchen</p>
      <div className="mt-1 flex items-center justify-between gap-2"><p className="text-lg font-bold">Room items</p><span className="flex items-center gap-1 text-xs font-semibold text-brand-800"><Plus size={13}/>Add</span></div>
      <div className="mt-3 grid gap-2">
        {roomItems.map(({title,count})=><div key={title} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-slate-200 bg-white p-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 rounded-md bg-brand-50 p-1.5 text-brand-800"><Box size={13}/></span>
            <div><p className="text-xs font-bold leading-tight">{title}</p><p className="mt-1 text-[10px] text-slate-600">Not assessed · {count}/25 photos</p></div>
          </div>
          <span className="flex items-center gap-1.5 text-brand-800"><ChevronRight size={13}/><Camera size={14}/><Images size={14}/></span>
        </div>)}
      </div>
    </div>}
    <div className="grid grid-cols-4 border-t border-slate-200 bg-white px-2 py-2">
      {[{name:"Home",Icon:House},{name:"Properties",Icon:Building2},{name:"Reports",Icon:ClipboardList},{name:"Guru",Icon:Sparkles}].map(({name,Icon})=><div key={name} className={`grid justify-items-center gap-0.5 text-[9px] ${name===(screen==="dashboard"?"Home":"Reports")?"font-bold text-brand-800":"text-slate-600"}`}><Icon size={14}/>{name}</div>)}
    </div>
  </div>;
}

export function SoftwareShowcase() {
  const [view,setView]=useState<"web"|"phone">("web");
  const [screen,setScreen]=useState<"dashboard"|"room">("dashboard");
  return <section id="software" aria-labelledby="software-showcase-title" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-11 sm:pt-16">
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="px-5 pb-5 pt-7 sm:px-8 sm:pb-6 sm:pt-9 lg:px-10">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-800">In360View software</p>
        <h2 id="software-showcase-title" className="mt-2 max-w-3xl text-3xl font-bold leading-tight tracking-tight text-brand-900 sm:text-[2.4rem]">From first photo to final report.</h2>
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-700 sm:text-base">Explore the web workspace and phone app.</p>
        <fieldset className="mt-5 flex flex-wrap gap-2">
          <legend className="sr-only">Choose a product view</legend>
          {([["web","Web workspace",Laptop],["phone","Phone app",Smartphone]] as const).map(([value,label,Icon])=><label key={value} className="relative cursor-pointer">
            <input type="radio" name="software-device" value={value} checked={view===value} onChange={()=>setView(value)} className="peer sr-only"/>
            <span className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:border-brand-800 peer-checked:border-brand-800 peer-checked:bg-brand-800 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-800"><Icon size={16}/>{label}</span>
          </label>)}
        </fieldset>
      </div>
      <div className={`grid items-center gap-5 bg-[#16132b] px-4 py-6 sm:px-8 sm:py-8 lg:min-h-[34rem] lg:gap-8 lg:px-10 ${view==="web"?"lg:grid-cols-[11rem_minmax(0,1fr)]":"lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"}`}>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[.12em] text-[#c0c5ee]">{view==="web"?"AT YOUR DESK":"AT THE PROPERTY"}</p>
          <h3 className="mt-2 text-xl font-semibold leading-snug text-white sm:text-2xl">{view==="web"?"Manage your inspections":"Work room by room"}</h3>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-300">{view==="web"?"See what’s drafted, completed or signed, all in one place.":"Start an inspection, capture evidence and assess each room as you go."}</p>
          {view==="phone" && <fieldset className="mt-4 flex flex-wrap gap-2">
            <legend className="sr-only">Choose a phone screen</legend>
            {([["dashboard","Dashboard"],["room","Room items"]] as const).map(([value,label])=><label key={value} className="cursor-pointer">
              <input type="radio" name="software-phone-screen" value={value} checked={screen===value} onChange={()=>setScreen(value)} className="peer sr-only"/>
              <span className="inline-flex min-h-10 items-center rounded-md border border-white/35 px-3 text-xs font-semibold text-white hover:border-white peer-checked:bg-white peer-checked:text-brand-900 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white">{label}</span>
            </label>)}
          </fieldset>}
        </div>
        <div aria-hidden="true">{view==="web"?<WebDashboard/>:<PhoneScreen screen={screen}/>}</div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 px-5 py-4 sm:px-8 lg:px-10">
        <p className="text-xs text-slate-600">Based on the live interface · Fictional data</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-brand-800">
          <Link href="/sample-reports" className="inline-flex min-h-11 items-center hover:underline">View example reports</Link>
          <Link href="/software-pricing" className="inline-flex min-h-11 items-center gap-1.5 hover:underline">See software plans <ArrowRight size={15}/></Link>
        </div>
      </div>
    </div>
  </section>;
}
