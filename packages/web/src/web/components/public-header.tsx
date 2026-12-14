import { useEffect,useRef,useState } from "react";
import { Link,useLocation } from "wouter";
import { ChevronDown,Menu,X,ArrowRight,ClipboardList,FileText,MapPin,Building2,House,UserRound,Search } from "lucide-react";
import { Logo } from "./logo";
import { LanguageSwitch } from "./language-switch";
import { useLang } from "../lib/i18n";

export function PublicHeader({onBook,onSignIn}:{onBook:()=>void;onSignIn?:()=>void}){
 const {lang,language}=useLang(),es=lang==="es"; const ro=language==="ro"; const [location]=useLocation();
 const [open,setOpen]=useState<string|null>(null),[mobile,setMobile]=useState(false);const ref=useRef<HTMLElement>(null);
 useEffect(()=>{setOpen(null);setMobile(false);},[location]);
 useEffect(()=>{const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node)){setOpen(null);setMobile(false);}};const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){const btn=ref.current?.querySelector<HTMLButtonElement>("[aria-expanded=true]");setOpen(null);setMobile(false);btn?.focus();}};document.addEventListener("pointerdown",close);document.addEventListener("keydown",key);return()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",key);};},[]);
 const groups=[{id:"services",label:ro?"Servicii":es?"Servicios":"Services",items:[
 {href:"/#services",label:ro?"Inventariere și inspecții":es?"Inventarios e inspecciones":"Inventories & inspections",icon:ClipboardList},
 {href:"/sample-reports",label:ro?"Exemple de rapoarte":es?"Ejemplos de informes":"Sample reports",icon:FileText},
 {href:"/areas",label:ro?"Zone deservite":es?"Zonas de cobertura":"Areas we cover",icon:MapPin},
 {href:"/#faq",label:ro?"Întrebări frecvente":es?"Preguntas frecuentes":"Inventory FAQs",icon:FileText}
 ]},{id:"solutions",label:ro?"Soluții":es?"Soluciones":"Solutions",items:[
 {href:"/letting-agents",label:ro?"Agenții imobiliare":es?"Agencias inmobiliarias":"Letting agents",icon:Building2},
 {href:"/landlords",label:ro?"Proprietari":es?"Propietarios":"Landlords",icon:House},
 {href:"/inventory-clerks",label:ro?"Inspectori imobiliari":es?"Inspectores":"Inventory clerks",icon:UserRound},
 {href:"/my-bookings",label:ro?"Verifică programarea":es?"Consultar reserva":"Track my booking",icon:Search}
 ]}];
 const close=()=>{setOpen(null);setMobile(false);};
 const book=()=>{close();onBook();};
 const navLink=(href:string,label:string)=> <Link href={href} onClick={close} className="rounded-lg px-2.5 py-2 text-sm font-medium text-ink-700 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-brand-800">{label}</Link>;
 const sign=onSignIn?<button type="button" onClick={()=>{close();onSignIn();}} className="whitespace-nowrap text-sm font-semibold text-brand-800">{ro?"Autentificare":es?"Acceder":"Sign in"}</button>:<Link href="/sign-in" onClick={close} className="whitespace-nowrap text-sm font-semibold text-brand-800">{ro?"Autentificare":es?"Acceder":"Sign in"}</Link>;
 return <header ref={ref} className="sticky top-0 z-40 border-b border-ink-100 bg-white">
 <div className="relative mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-4 px-5">
 <Link href="/" onClick={close} className="shrink-0" aria-label={ro?"In360View — Acasă":es?"In360View — Inicio":"In360View — Home"}><Logo size={26} withTagline/></Link>
 <nav aria-label={ro?"Navigare principală":es?"Navegación principal":"Main navigation"} className="hidden items-center gap-1 xl:flex">
 {groups.map(g=><div className="relative" key={g.id}><button type="button" aria-expanded={open===g.id} aria-controls={"public-nav-"+g.id} onClick={()=>setOpen(open===g.id?null:g.id)} className="flex items-center gap-1 rounded-lg px-2.5 py-2.5 text-sm font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-800">{g.label}<ChevronDown className={"size-3.5 transition-transform "+(open===g.id?"rotate-180":"")}/></button>
 {open===g.id&&<div id={"public-nav-"+g.id} className="absolute left-0 top-full z-50 mt-3 w-64 rounded-2xl border border-ink-100 bg-white p-2 shadow-xl">{g.items.map(i=><a key={i.href} href={i.href} onClick={close} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-800"><i.icon className="size-4 shrink-0 text-brand-800"/>{i.label}</a>)}</div>}</div>)}
 {navLink("/technology",ro?"Tehnologie":es?"Tecnología":"Technology")}{navLink("/prices",ro?"Tarife":es?"Precios":"Inspection prices")}{navLink("/software-pricing","Software pricing")}{navLink("/founding-50","Founding 50")}
 </nav>
 <div className="hidden shrink-0 items-center gap-4 xl:flex"><LanguageSwitch/>{sign}<button type="button" onClick={book} className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-brand-800 px-4 text-sm font-semibold text-white hover:bg-brand-900">{ro?"Trimite o solicitare":es?"Consultar disponibilidad":"Make an enquiry"}<ArrowRight className="size-4"/></button></div>
 <button type="button" aria-expanded={mobile} aria-controls="public-mobile-nav" aria-label={ro?(mobile?"Închide meniul":"Deschide meniul"):es?(mobile?"Cerrar menú":"Abrir menú"):(mobile?"Close menu":"Open menu")} onClick={()=>{setOpen(null);setMobile(v=>!v);}} className="grid size-11 place-items-center rounded-xl text-brand-800 hover:bg-brand-50 xl:hidden">{mobile?<X/>:<Menu/>}</button>
 {mobile&&<nav id="public-mobile-nav" className="absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-76px)] overflow-y-auto border-b border-ink-100 bg-white px-5 pb-5 shadow-xl xl:hidden">
 {groups.map(g=><details key={g.id} className="border-b border-ink-100 py-3"><summary className="cursor-pointer text-sm font-semibold text-brand-800">{g.label}</summary><div className="mt-2 grid gap-1">{g.items.map(i=><a key={i.href} href={i.href} onClick={close} className="flex items-center gap-3 rounded-lg px-2 py-3 text-sm text-ink-700 hover:bg-brand-50"><i.icon className="size-4 text-brand-800"/>{i.label}</a>)}</div></details>)}
 <div className="grid gap-1 py-2">{navLink("/technology",ro?"Tehnologie":es?"Tecnología":"Technology")}{navLink("/prices",ro?"Tarife":es?"Precios":"Inspection prices")}{navLink("/software-pricing","Software pricing")}{navLink("/founding-50","Founding 50")}</div><div className="flex flex-wrap items-center justify-between gap-4 border-t border-ink-100 pt-4">{sign}<LanguageSwitch/></div><button type="button" onClick={book} className="mt-4 min-h-12 w-full rounded-xl bg-brand-800 px-4 text-sm font-semibold text-white">{ro?"Trimite o solicitare":es?"Consultar disponibilidad":"Make an enquiry"}</button></nav>}
 </div></header>;
}
