import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./software-device-frames.css";
import {
  ArrowRight, Box, Building2, CalendarDays, Camera, Check, ChevronRight,
  CircleCheck, ClipboardList, FileText, House, Plus,
  ShieldCheck, Sparkles, UserRound, UsersRound,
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
type MobileScreen = "dashboard" | "room" | "properties" | "reports" | "guru" | "account" | "clients";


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

const demoPhoneWidth=390;

function PhoneViewport({screen,setScreen}:{screen:MobileScreen;setScreen:(next:MobileScreen)=>void}) {
  const bounds=useRef<HTMLDivElement>(null);
  const [fit,setFit]=useState({scale:.42,height:760});
  useLayoutEffect(()=>{
    const el=bounds.current;
    if(!el)return;
    const measure=()=>{
      const {width,height}=el.getBoundingClientRect();
      if(width<=0||height<=0)return;
      const scale=width/demoPhoneWidth;
      const logicalHeight=height/scale;
      setFit(current=>current.scale===scale&&current.height===logicalHeight?current:{scale,height:logicalHeight});
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(el);
    return ()=>observer.disconnect();
  },[]);
  return <div ref={bounds} className="iv-phone-viewport">
    <div className="iv-phone-app-sheet" style={{width:demoPhoneWidth,height:fit.height,transform:`scale(${fit.scale})`}}>
      <PhoneScreen screen={screen} setScreen={setScreen}/>
    </div>
  </div>;
}

const demoPhoneTabs=[
  {name:"Home",value:"dashboard",Icon:House},
  {name:"Properties",value:"properties",Icon:Building2},
  {name:"Reports",value:"reports",Icon:ClipboardList},
  {name:"Guru",value:"guru",Icon:Sparkles},
  {name:"Account",value:"account",Icon:UserRound},
] as const;

function PhoneScreen({screen,setScreen}:{screen:MobileScreen;setScreen:(next:MobileScreen)=>void}) {
  const scroller=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(scroller.current)scroller.current.scrollTop=0;},[screen]);
  const roomItems=[{title:"Walls",count:5},{title:"Ceiling",count:5},{title:"Floor / Floor covering",count:4},{title:"Skirting",count:0},{title:"Doors & frames",count:0},{title:"Windows & sills",count:0},{title:"Window coverings",count:0},{title:"Lighting",count:0},{title:"Electrical sockets & switches",count:5},{title:"Heating / Radiators",count:0},{title:"Worktops",count:5}];
  const activeTab=screen==="room"?"reports":screen;
  return <div className="iv-phone-native">
    <header className="iv-phone-native-header"><Logo size={32}/><span>Workspace</span></header>
    <div className="iv-phone-native-scroll" ref={scroller}>
      {screen==="dashboard" ? <>
        <div className="iv-phone-native-title"><h3>Dashboard</h3><p>Your inspections at a glance</p></div>
        <div className="iv-phone-native-body">
          <button type="button" className="iv-demo-action iv-demo-primary" onClick={()=>setScreen("room")}><Plus size={21}/> Start an inspection</button>
          <button type="button" className="iv-demo-action iv-demo-guru" onClick={()=>setScreen("guru")}><Sparkles size={23}/><span><strong>Open Guru assistant</strong><small>Sort room photos, review reports and get help</small></span><ChevronRight size={19}/></button>
          <button type="button" className="iv-demo-action" onClick={()=>setScreen("clients")}><UsersRound size={19}/> Clients</button>
          <h4>Your workload</h4>
          <div className="iv-demo-workload">
            {[workload[1]!,workload[3]!,workload[2]!,workload[0]!].map(({label,value,Icon})=><div className="iv-demo-tile" key={label}><span><Icon size={18}/></span><strong>{value}</strong><small>{label}</small></div>)}
          </div>
          <h4>Upcoming inspections</h4>
          <p className="iv-demo-empty">No upcoming inspections listed.</p>
          <div className="iv-demo-reports-heading"><h4>Recent reports</h4><button type="button" onClick={()=>setScreen("reports")}>View all</button></div>
          <DemoPhoneReports showMultiple onOpen={()=>setScreen("room")}/>
        </div>
      </> : screen==="room" ? <div className="iv-phone-native-body">
        <div className="iv-demo-reports-heading"><h4>Room items</h4><span className="iv-demo-room">Kitchen</span></div>
        <p className="iv-demo-muted">Example Court, Flat 2</p>
        {roomItems.map(({title,count})=><div className="iv-demo-room-row" key={title}><span className="iv-demo-room-icon"><Box size={17}/></span><span><strong>{title}</strong><small>Not assessed · {count}/25 photos</small></span><Camera size={18} aria-hidden="true"/><ChevronRight size={16} aria-hidden="true"/></div>)}
      </div> : <>
        <div className="iv-phone-native-title"><h3>{{guru:"Guru assistant",reports:"Reports",properties:"Properties",account:"Account",clients:"Clients"}[screen]}</h3></div>
        <div className="iv-phone-native-body">
          {screen==="guru"?<><h4>Sort room photos</h4><p className="iv-demo-muted">Review photos assigned to the kitchen.</p><button type="button" className="iv-demo-action" onClick={()=>setScreen("room")}>Open kitchen <ChevronRight size={17}/></button></>
          :screen==="account"?<div className="iv-demo-empty">Demo clerk · Example workspace</div>
          :screen==="clients"?<div className="iv-demo-empty">Example Court Lettings</div>
          :<DemoPhoneReports onOpen={()=>setScreen("room")}/>}
        </div>
      </>}
    </div>
    <nav aria-label="Phone app demo" className="iv-demo-tabs">
      {demoPhoneTabs.map(({name,value,Icon})=><button type="button" key={name} aria-current={value===activeTab?"page":undefined} onClick={()=>setScreen(value)}><Icon size={21}/>{name}</button>)}
    </nav>
  </div>;
}

function DemoPhoneReports({showMultiple=false,onOpen}:{showMultiple?:boolean;onOpen:()=>void}) {
  return <div className="iv-demo-report-list">
    {recent.slice(0,showMultiple?2:1).map((item,index)=>{
      const Row=index===0?"button":"div";
      return <Row key={item.ref} className="iv-demo-report" onClick={index===0?onOpen:undefined}>
        <div><strong>{item.property}</strong><small>{item.kind} · {item.rooms}</small></div>
        <span data-status={item.status}>{item.status}</span>
      </Row>;
    })}
  </div>;
}

export function SoftwareShowcase() {
  const [screen,setScreen]=useState<MobileScreen>("dashboard");
  return <section id="software" aria-labelledby="software-showcase-title" className="mx-auto max-w-7xl scroll-mt-24 px-4 pt-11 sm:px-5 sm:pt-16">
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="grid min-w-0 items-center gap-6 bg-[#f4f5fa] px-4 py-7 sm:px-7 sm:py-10 lg:grid-cols-[minmax(13rem,1fr)_minmax(0,3fr)] lg:gap-8 lg:px-9">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-brand-800">In360View software</p>
          <h2 id="software-showcase-title" className="mt-2 text-3xl font-bold leading-tight tracking-tight text-brand-900 sm:text-[2.4rem]">From first photo to final report.</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700">Property inventory software for UK clerks. Capture on your phone, finish on the web.</p>
        </div>
        <div className="iv-device-stage">
          <div aria-label="Interactive phone preview" data-device-preview="phone" className="iv-phone">
            <span aria-hidden="true" className="iv-phone-volume"/><span aria-hidden="true" className="iv-phone-power"/>
            <div className="iv-phone-glass">
              <div aria-hidden="true" className="iv-phone-status">
                <span>9:41</span>
                <span className="iv-phone-island"><i/></span>
                <svg viewBox="0 0 36 12" width="26" height="9" fill="currentColor">
                  <path d="M1 8h2v3H1zm4-2h2v5H5zm4-2h2v7H9zm4-3h2v10h-2zM19 4h13v6H19zm14 2h2v2h-2z"/>
                </svg>
              </div>
              <PhoneViewport screen={screen} setScreen={setScreen}/>
              <span aria-hidden="true" className="iv-phone-home"/>
            </div>
          </div>
          <div aria-label="Interactive laptop preview" data-device-preview="laptop" className="iv-laptop">
            <div className="iv-laptop-lid">
              <span aria-hidden="true" className="iv-laptop-camera"/>
              <div tabIndex={0} role="region" aria-label="Laptop demo screen" className="iv-laptop-screen iv-device-scroll">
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
          </div>
        </div>
      </div>
      {import.meta.env.VITE_REPORT_TEMPLATE_STUDIO === "1" && (
        <div className="border-t border-slate-200 bg-white px-5 py-5 sm:px-8 lg:px-9">
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <div className="flex min-w-0 items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-800">
                <FileText size={19} aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-lg font-bold leading-snug text-brand-900">Report Template Studio</h3>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-700">Choose from five cover designs, then make the title, font, colours and photo placement your own.</p>
                <p className="mt-1 text-xs font-semibold text-brand-800">Included with Founding 50</p>
              </div>
            </div>
            <Link href="/account/report-templates" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-brand-200 px-3.5 text-sm font-semibold text-brand-800 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2">
              Open Template Studio <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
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
