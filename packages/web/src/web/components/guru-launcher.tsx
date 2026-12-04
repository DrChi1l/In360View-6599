import {useEffect,useRef,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Link,useLocation} from "wouter";
import {ArrowUpRight,Settings2,GraduationCap,X} from "lucide-react";
import {GuruAvatar} from "./guru-avatar";
import {useMe} from "../queries/account";
import {client} from "../lib/api";

/** Private operator hub. Public Guru chat and its FAQ routes remain unchanged. */
export function GuruLauncher(){
 const me=useMe(),[location]=useLocation();
 const admin=me.isSuccess&&me.data?.role==="admin"&&!me.data?.disabled;
 const [open,setOpen]=useState(false);
 const launcher=useRef<HTMLButtonElement>(null),closeRef=useRef<HTMLButtonElement>(null),panel=useRef<HTMLElement>(null);
 const status=useQuery({queryKey:["guru-cloud-status",me.data?.id],queryFn:()=>client.guruTraining.cloudStatus(),enabled:admin&&open,staleTime:0});
 useEffect(()=>{setOpen(false);},[location,me.data?.id,admin]);
 useEffect(()=>{
  if(!open)return;
  closeRef.current?.focus({preventScroll:true});
  const close=()=>{setOpen(false);launcher.current?.focus({preventScroll:true});};
  const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();close();}};
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!panel.current?.contains(e.target)&&!launcher.current?.contains(e.target))setOpen(false);};
  document.addEventListener("keydown",key);document.addEventListener("pointerdown",outside);
  return()=>{document.removeEventListener("keydown",key);document.removeEventListener("pointerdown",outside);};
 },[open]);
 if(!admin)return null;
 const close=()=>{setOpen(false);launcher.current?.focus({preventScroll:true});};
 const options=[{href:"/guru-management",title:"Management",detail:"AI status, capabilities and vocabulary",icon:Settings2},{href:"/guru-training",title:"Training Centre",detail:"Teach Guru, approve photos and test accuracy",icon:GraduationCap}];
 return <div className="fixed right-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-3 md:right-6 md:bottom-6">
 {open&&<section ref={panel} id="guru-operator-panel" aria-label="Guru workspace" className="w-[340px] max-w-full max-h-[calc(100dvh-10rem-env(safe-area-inset-bottom))] overflow-y-auto rounded-2xl border border-ink-100 bg-white shadow-[0_18px_65px_-18px_rgba(11,3,51,.3)]">
 <header className="flex items-center gap-3 border-b border-ink-100 p-4"><GuruAvatar className="size-12 shrink-0"/><div className="min-w-0 flex-1"><h2 className="font-semibold text-brand-900">Guru</h2><p className="text-xs text-ink-500">Your private AI workspace</p></div><button ref={closeRef} type="button" onClick={close} aria-label="Close Guru" className="grid size-9 place-items-center rounded-full text-ink-500 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-800"><X className="size-5"/></button></header>
 <div className="space-y-3 p-4"><p className="text-sm text-ink-700">What would you like to do?</p>{options.map(o=><Link key={o.href} href={o.href} onClick={()=>setOpen(false)} className="flex items-center gap-3 rounded-xl border border-ink-100 p-3 hover:border-brand-200 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-800"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-800"><o.icon className="size-5"/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-brand-900">{o.title}</span><span className="mt-1 block text-xs leading-relaxed text-ink-500">{o.detail}</span></span><ArrowUpRight className="size-4 shrink-0 text-brand-800"/></Link>)}
 <div className="border-t border-ink-100 pt-3 text-xs text-ink-500"><p className="font-medium text-ink-700">{status.isPending?"Checking AI configuration…":status.isError?"AI status unavailable":status.data?.configured?"Hosted vision · Configured for testing":"Hosted vision · Not configured"}</p>{status.data&&<p className="mt-1">{status.data.used}/{status.data.limit} monthly pilot requests used. Manual approval required.</p>}</div></div>
 </section>}
 <button ref={launcher} type="button" aria-label={open?"Close Guru workspace":"Open Guru workspace"} aria-expanded={open} aria-controls={open?"guru-operator-panel":undefined} onClick={()=>open?close():setOpen(true)} className="flex h-14 items-center gap-2 rounded-full bg-brand-900 p-1.5 pr-4 text-sm font-semibold text-white shadow-lg hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"><GuruAvatar className="size-11"/><span>Guru</span></button>
 </div>;
}
