import { useEffect, useRef, useState } from "react";
import "./software-device-frames.css";
import {
  ArrowRight, Box, Building2, CalendarDays, Camera, Check, ChevronRight,
  CircleCheck, ClipboardList, FileText, House, Laptop, Plus,
  ShieldCheck, Smartphone, Sparkles,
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
 ] as const;
type WebScreen = typeof sideNav[number]["name"];
type MobileScreen = "dashboard" | "room" | "properties" | "reports" | "guru";


function RecentCards({onOpen,phone=false,showMultiple=true}:{onOpen?: (ref:string)=>void;phone?:boolean;showMultiple?:boolean} = {}) {
  const tones = { Draft: "bg-amber-50 text-amber-900", Completed: "bg-blue-50 text-blue-900", Signed: "bg-emerald-50 text-emerald-900" };
  return <div className="grid gap-2.5">
    {recent.slice(0,showMultiple?2:1).map(row => {
      const open = onOpen && (!phone || row.ref===recent[0].ref) ? onOpen : undefined;
      const Wrapper = open ? "button" : "div";
      return <Wrapper key={row.ref} onClick={open ? ()=>open(row.ref) : undefined} className="min-w-0 rounded-lg border border-slate-200 bg-white p-2.5 text-left sm:p-3">
        <span className="flex flex-wrap items-start justify-between gap-1.5">
          <span className="min-w-0 text-xs font-bold leading-relaxed text-slate-900">{row.property}</span>
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${tones[row.status]}`}>{row.status}</span>
        </span>
        <span className="mt-1 block text-[11px] text-slate-600">{row.kind} · {row.rooms}</span>
      </Wrapper>;
    })}
  </div>;
}

function WebDashboard() {
  const [page,setPage]=useState<WebScreen>("Home");
  const [selected,setSelected]=useState<string>();
  const go=(next:WebScreen)=>{setSelected(undefined);setPage(next);};
  const report=recent.find(row=>row.ref===selected);
  return <div className="mx-auto grid w-full overflow-hidden rounded-[.45rem] bg-[#f6f7fa] text-slate-900 md:grid-cols-[6.85rem_minmax(0,1fr)] lg:grid-cols-[8rem_minmax(0,1fr)]">
    <div className="iv-laptop-navigation border-b border-slate-200 bg-white px-2.5 py-2 md:border-b-0 md:border-r md:py-4">
      <div className="px-1"><Logo size={18}/></div>
      <p className="mb-3 mt-4 hidden px-1.5 md:block text-[8px] font-semibold uppercase tracking-[.16em] text-slate-500">Workspace</p>
      <nav aria-label="Web demo" className="mt-1 flex flex-wrap gap-1 md:block">
        {sideNav.map(({name,Icon})=><button type="button" aria-label={name} aria-current={page===name?"page":undefined} onClick={()=>go(name)} key={name} className={`mt-0.5 flex min-h-8 items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-[10px] font-medium md:w-full ${page===name?"bg-brand-800 text-white":"text-slate-700 hover:bg-slate-100"}`}><Icon size={12} className="shrink-0"/><span>{name==="Inspection diary"?<><span className="hidden sm:inline">Inspection </span>diary</>:name}</span></button>)}
      </nav>
      <span className="mt-6 hidden items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-1 text-[10px] font-semibold text-emerald-800 md:inline-flex"><Check size={11}/>Synced</span>
    </div>
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-3.5 sm:px-4">
        <div><p className="text-sm font-bold">{page==="Home"?"Inspection workspace":page}</p><p className="mt-0.5 text-[10px] text-slate-600">{page==="Home"?"Your inspections at a glance":"Example workspace"}</p></div>
        <button type="button" onClick={()=>go("Properties")} className="inline-flex min-h-8 items-center gap-1 rounded-md bg-brand-800 px-2 text-[10px] font-semibold text-white"><Building2 size={12}/>Properties</button>
      </div>
      <div className="min-h-[17.5rem] p-3 sm:p-4">
      {page==="Home" ? <>
        <div className="grid grid-cols-2 gap-2">
          {workload.map(({webLabel,value,webValue,Icon})=><div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-2" key={webLabel}>
            <span className="rounded-md bg-brand-50 p-1.5 text-brand-800"><Icon size={13}/></span>
            <div><p className="text-sm font-bold leading-none">{webValue ?? value}</p><p className="mt-1 text-[10px] leading-tight text-slate-600">{webLabel}</p></div>
          </div>)}
        </div>
        <p className="mb-2 mt-4 text-xs font-bold">Recent inspections</p>
        <RecentCards onOpen={ref=>{setPage("Reports");setSelected(ref);}}/>
        <p className="mb-2 mt-4 text-xs font-bold">Upcoming inspections</p>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">No upcoming inspections listed.</div>
      </> : page==="Reports" ? report ?
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
          <button type="button" onClick={()=>setSelected(undefined)} className="min-h-8 text-xs font-semibold text-brand-800">‹ All reports</button>
          <p className="text-sm font-bold">{report.property}</p>
          <p className="text-xs text-slate-600">{report.kind} · {report.status} · {report.rooms}</p>
          <p className="text-xs text-slate-600">{report.ref}</p>
        </div> : <RecentCards onOpen={setSelected}/> : page==="Properties" ?
        <RecentCards onOpen={ref=>{setPage("Reports");setSelected(ref);}}/> :
        <div className="rounded-lg border border-slate-200 bg-white p-3"><p className="text-xs font-bold">Friday · 10:00</p><p className="mt-1 text-xs text-slate-600">Example Court, Flat 2 · Check-in</p></div>}
      </div>
    </div>
  </div>;
}

function PhoneScreen({screen,setScreen}:{screen:MobileScreen;setScreen:(next:MobileScreen)=>void}) {
  const scroller=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(scroller.current)scroller.current.scrollTop=0;},[screen]);
  const roomItems = [{title:"Walls",count:5,assessed:true},{title:"Ceiling",count:3,assessed:true},{title:"Floor covering",count:4,assessed:false},{title:"Doors & frames",count:2,assessed:false}];
  return <div className="mx-auto flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#f6f7fa] text-slate-900">
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-slate-200 bg-white px-2.5 py-2">
      <Logo size={18}/><span className="text-[8px] font-bold uppercase tracking-wider text-slate-600">Workspace</span>
    </div>
    <div className="iv-device-scroll min-h-0 flex-1" ref={scroller}>
    {screen==="dashboard" ? <div className="flex-1 p-3">
      <p className="text-lg font-bold leading-tight">Dashboard</p>
      <p className="mt-1 text-[11px] text-slate-600">Your inspections at a glance</p>
      <button type="button" onClick={()=>setScreen("room")} className="mt-3 flex min-h-9 w-full items-center justify-center gap-2 rounded-md bg-brand-800 px-2 py-2 text-xs font-bold text-white"><Plus size={15}/>Start an inspection</button>
      <button type="button" onClick={()=>setScreen("guru")} className="mt-2 flex min-h-9 w-full items-center gap-2 rounded-md border border-slate-200 bg-white p-2 text-xs font-semibold text-brand-800"><Sparkles size={15}/>Open Guru assistant</button>
      <p className="mt-3 text-xs font-bold">Your workload</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {[workload[1]!,workload[3]!,workload[2]!,workload[0]!].map(({label,value,Icon})=><div key={label} className="min-w-0 rounded-md border border-slate-200 bg-white p-2">
          <Icon width={14} height={14} className="text-brand-800"/><p className="mt-1 text-base font-bold leading-none">{value}</p><p className="mt-1 text-[10px] text-slate-600">{label}</p>
        </div>)}
      </div>
      <p className="mb-2 mt-3 text-xs font-bold">Recent reports</p><RecentCards phone onOpen={()=>setScreen("reports")}/>
    </div> : screen==="room" ? <div className="flex-1 space-y-2.5 p-3">
      <div>
        <p className="text-xs font-semibold text-slate-600">Example Court, Flat 2</p>
        <p className="mt-0.5 text-lg font-bold leading-tight text-slate-900">Kitchen</p>
      </div>
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <img src="/images/software-kitchen.webp" alt="" loading="lazy" width={550} height={365} className="h-[4.25rem] w-full object-cover"/>
        <p className="flex items-center gap-1.5 px-2 py-1.5 text-[10px] font-semibold text-brand-800"><Camera size={12}/> Room overview</p>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold">Room items</p>
        <span className="text-[10px] font-medium text-slate-600">2 of 4 assessed</span>
      </div>
      <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
        {roomItems.map(({title,count,assessed})=><div key={title} className="flex items-center gap-2 px-2 py-1.5">
          <span className="shrink-0 rounded-md bg-brand-50 p-1.5 text-brand-800"><Box size={12}/></span>
          <div className="min-w-0 flex-1"><p className="text-[11px] font-bold leading-tight">{title}</p><p className={`mt-0.5 text-[10px] ${assessed?"text-emerald-800":"text-slate-600"}`}>{assessed?"Assessed":"To assess"}</p></div>
          <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-slate-600"><Camera size={11}/>{count}</span>
        </div>)}
      </div>
    </div> : <div className="flex-1 p-3">
      <p className="mb-2 text-lg font-bold leading-tight">{screen==="guru"?"Guru assistant":screen==="reports"?"Reports":"Properties"}</p>
      {screen==="guru" ? <div className="rounded-lg border border-slate-200 bg-white p-3"><p className="text-xs font-bold">Sort room photos</p><p className="mt-2 text-xs leading-relaxed text-slate-600">Review photos already assigned to the kitchen and see what’s left to assess.</p><button type="button" onClick={()=>setScreen("room")} className="mt-2 flex min-h-9 items-center gap-1 text-xs font-semibold text-brand-800">Open kitchen <ChevronRight size={12}/></button></div> : <RecentCards phone showMultiple={false} onOpen={()=>setScreen("room")}/>}
    </div>}
    </div>
    <nav aria-label="Phone app demo" className="grid shrink-0 grid-cols-4 border-t border-slate-200 bg-white px-1 py-1">
      {([{name:"Home",value:"dashboard",Icon:House},{name:"Properties",value:"properties",Icon:Building2},{name:"Reports",value:"reports",Icon:ClipboardList},{name:"Guru",value:"guru",Icon:Sparkles}] as const).map(({name,value,Icon})=>{
        const active=value===(screen==="room"?"reports":screen);
        return <button type="button" key={name} aria-current={active?"page":undefined} onClick={()=>setScreen(value)} className={`grid min-h-9 place-content-center justify-items-center gap-0.5 text-[8px] tracking-[-.025em] ${active?"font-bold text-brand-800":"text-slate-600 hover:text-brand-800"}`}><Icon size={14}/>{name}</button>;
      })}
    </nav>
  </div>;
}

export function SoftwareShowcase() {
  const [device,setDevice]=useState<"web"|"phone">("web");
  const [screen,setScreen]=useState<MobileScreen>("dashboard");
  const web=device==="web";
  return <section id="software" aria-labelledby="software-showcase-title" className="mx-auto max-w-7xl scroll-mt-24 px-4 pt-11 sm:px-5 sm:pt-16">
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="grid min-w-0 items-center gap-6 bg-[#f4f5fa] px-4 py-7 sm:px-7 sm:py-10 lg:grid-cols-[minmax(13rem,1fr)_minmax(0,3fr)] lg:gap-8 lg:px-9">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-800">In360View software</p>
          <h2 id="software-showcase-title" className="mt-2 text-3xl font-bold leading-tight tracking-tight text-brand-900 sm:text-[2.4rem]">From first photo to final report.</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700">Property inventory software for UK clerks. Capture on your phone, finish on the web.</p>
          <div role="group" aria-label="Choose a device to try" className="mt-4 flex flex-wrap gap-2">
            {([["web","Web workspace",Laptop],["phone","Phone app",Smartphone]] as const).map(([value,label,Icon])=><button type="button" key={value} aria-pressed={device===value} onClick={()=>setDevice(value)} className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800 ${device===value?"border-brand-800 bg-brand-800 text-white":"border-slate-300 bg-white text-brand-900 hover:border-brand-800"}`}><Icon size={15} aria-hidden="true"/>{label}</button>)}
          </div>
          <p className="mt-3 text-xs font-medium leading-relaxed text-slate-600">Choose a device, then click through the demo.</p>
        </div>
        <div className="iv-device-stage" data-active-device={device}>
          <div aria-label="Interactive laptop preview" data-device-preview="laptop" className="iv-laptop">
            <div className="iv-laptop-lid">
              <span aria-hidden="true" className="iv-laptop-camera"/>
              <div inert={!web} aria-hidden={!web} tabIndex={web?0:undefined} role="region" aria-label="Laptop demo screen" className="iv-laptop-screen iv-device-scroll">
                <WebDashboard/>
              </div>
            </div>
            <svg aria-hidden="true" className="iv-laptop-base" viewBox="0 0 960 34" preserveAspectRatio="none">
              <defs>
                <linearGradient id="iv-laptop-deck" x2="0" y2="1"><stop stopColor="#d5dae3"/><stop offset="1" stopColor="#737e90"/></linearGradient>
                <linearGradient id="iv-laptop-edge" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#7d8997"/><stop offset="1" stopColor="#323b4a"/></linearGradient>
              </defs>
              <path d="M39 0h882l37 12H2Z" fill="url(#iv-laptop-deck)"/>
              <path d="M2 12h956v5c-13 10-52 15-97 16H99C54 32 15 27 2 17Z" fill="url(#iv-laptop-edge)"/>
              <path d="M411 12h138c-3 4-7 6-15 6H426c-8 0-12-2-15-6Z" fill="#303946"/>
              <path d="M4 12h952" stroke="#e2e6ee" strokeOpacity=".65"/>
            </svg>
            {!web&&<button type="button" onClick={()=>setDevice("web")} aria-label="Bring laptop preview forward" className="iv-device-select"/>}
          </div>
          <div aria-label="Interactive phone preview" data-device-preview="phone" className="iv-phone">
            <span aria-hidden="true" className="iv-phone-volume"/><span aria-hidden="true" className="iv-phone-power"/>
            <div className="iv-phone-glass" inert={web} aria-hidden={web}>
              <div aria-hidden="true" className="iv-phone-status">
                <span>9:41</span>
                <span className="iv-phone-island"><i/></span>
                <svg viewBox="0 0 36 12" width="26" height="9" fill="currentColor">
                  <path d="M1 8h2v3H1zm4-2h2v5H5zm4-2h2v7H9zm4-3h2v10h-2zM19 4h13v6H19zm14 2h2v2h-2z"/>
                </svg>
              </div>
              <PhoneScreen screen={screen} setScreen={setScreen}/>
              <span aria-hidden="true" className="iv-phone-home"/>
            </div>
            {web&&<button type="button" onClick={()=>setDevice("phone")} aria-label="Bring phone preview forward" className="iv-device-select"/>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-slate-200 px-5 py-4 sm:px-8 lg:px-9">
        <p className="text-xs text-slate-600">Interactive demo · Fictional data</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-brand-800">
          <Link href="/sample-reports" className="inline-flex min-h-11 items-center hover:underline">View example reports</Link>
          <Link href="/software-pricing" className="inline-flex min-h-11 items-center gap-1.5 hover:underline">See software plans <ArrowRight size={15}/></Link>
        </div>
      </div>
    </div>
  </section>;
}
