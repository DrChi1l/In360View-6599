import { useCallback,useEffect,useRef,useState } from "react";
import { Link,useLocation } from "wouter";
import { ChevronDown,Menu,X,ArrowRight,ClipboardList,FileText,MapPin,Building2,House,UserRound,Search } from "lucide-react";
import { Logo } from "./logo";
import { LanguageSwitch } from "./language-switch";
import { useLang } from "../lib/i18n";

export function PublicHeader({onBook,onSignIn}:{onBook:()=>void;onSignIn?:()=>void}){
 const {lang,language}=useLang(),es=lang==="es"; const ro=language==="ro"; const [location]=useLocation();
 const [open,setOpen]=useState<string|null>(null),[mobile,setMobile]=useState(false);
 const ref=useRef<HTMLElement>(null),dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),closeButton=useRef<HTMLButtonElement>(null);
 const previousOverflow=useRef<string|null>(null);
 const restoreScroll=useCallback(()=>{
  if(previousOverflow.current===null)return;
  document.documentElement.style.overflow=previousOverflow.current;
  previousOverflow.current=null;
 },[]);
 const closeMobile=useCallback(()=>{
  dialog.current?.close();
  restoreScroll();
  setMobile(false);
 },[restoreScroll]);
 const openMobile=()=>{
  const panel=dialog.current;
  if(!panel||panel.open)return;
  setOpen(null);
  panel.showModal();
  previousOverflow.current=document.documentElement.style.overflow;
  document.documentElement.style.overflow="hidden";
  setMobile(true);
  closeButton.current?.focus({preventScroll:true});
 };
 useEffect(()=>{setOpen(null);closeMobile();},[location,closeMobile]);
 useEffect(()=>{
  const outside=(event:PointerEvent)=>{if(!ref.current?.contains(event.target as Node))setOpen(null);};
  const key=(event:KeyboardEvent)=>{
   if(event.key!=="Escape"||dialog.current?.open)return;
   const button=ref.current?.querySelector<HTMLButtonElement>("nav [aria-expanded=true]");
   setOpen(null);button?.focus();
  };
  const desktop=window.matchMedia("(min-width: 80rem)");
  const resize=()=>{if(desktop.matches)closeMobile();};
  document.addEventListener("pointerdown",outside);
  document.addEventListener("keydown",key);
  desktop.addEventListener("change",resize);
  return ()=>{
   document.removeEventListener("pointerdown",outside);
   document.removeEventListener("keydown",key);
   desktop.removeEventListener("change",resize);
   restoreScroll();
  };
 },[closeMobile,restoreScroll]);
 useEffect(()=>{
  if(!mobile)return;
  const theme=document.createElement("meta");
  theme.name="theme-color";theme.content="#17152d";
  document.head.prepend(theme);
  return ()=>theme.remove();
 },[mobile]);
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
 const close=()=>{setOpen(null);closeMobile();};
 const book=()=>{close();onBook();};
 const navLink=(href:string,label:string)=> <Link href={href} onClick={close} className="rounded-lg px-2.5 py-2 text-sm font-medium text-ink-700 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-brand-800">{label}</Link>;
 const signLabel=ro?"Autentificare":es?"Acceder":"Sign in";
 const bookLabel=ro?"Trimite o solicitare":es?"Consultar disponibilidad":"Make an enquiry";
 const openLabel=ro?"Deschide meniul":es?"Abrir menú":"Open menu";
 const closeLabel=ro?"Închide meniul":es?"Cerrar menú":"Close menu";
 const navLabel=ro?"Navigare principală":es?"Navegación principal":"Main navigation";
 const signLink=(className:string)=>onSignIn
  ? <button type="button" onClick={()=>{close();onSignIn();}} className={className}>{signLabel}</button>
  : <Link href="/sign-in" onClick={close} className={className}>{signLabel}</Link>;
 const sign=signLink("whitespace-nowrap text-sm font-semibold text-brand-800");
 const menuRow="flex min-h-14 items-center justify-between gap-3 border-b border-white/20 py-3 text-lg font-medium leading-tight text-white hover:text-[#ffdc89] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdc89]";
 const mobileLinks=[
  ["/technology",ro?"Tehnologie":es?"Tecnología":"Technology"],
  ["/prices",ro?"Tarife":es?"Precios":"Inspection prices"],
  ["/software-pricing","Software pricing"],
  ["/founding-50","Founding 50"],
  ["/contact",ro?"Contact":es?"Contacto":"Contact"],
 ] as const;
 return <header ref={ref} className="sticky top-0 z-40 border-b border-ink-100 bg-white">
 <div className="relative mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-4 px-5">
 <Link href="/" onClick={close} className="shrink-0" aria-label={ro?"In360View — Acasă":es?"In360View — Inicio":"In360View — Home"}><Logo size={26} withTagline/></Link>
 <nav aria-label={ro?"Navigare principală":es?"Navegación principal":"Main navigation"} className="hidden items-center gap-1 xl:flex">
 {groups.map(g=><div className="relative" key={g.id}><button type="button" aria-expanded={open===g.id} aria-controls={"public-nav-"+g.id} onClick={()=>setOpen(open===g.id?null:g.id)} className="flex items-center gap-1 rounded-lg px-2.5 py-2.5 text-sm font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-800">{g.label}<ChevronDown className={"size-3.5 transition-transform "+(open===g.id?"rotate-180":"")}/></button>
 {open===g.id&&<div id={"public-nav-"+g.id} className="absolute left-0 top-full z-50 mt-3 w-64 rounded-2xl border border-ink-100 bg-white p-2 shadow-xl">{g.items.map(i=><a key={i.href} href={i.href} onClick={close} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-800"><i.icon className="size-4 shrink-0 text-brand-800"/>{i.label}</a>)}</div>}</div>)}
 {navLink("/technology",ro?"Tehnologie":es?"Tecnología":"Technology")}{navLink("/prices",ro?"Tarife":es?"Precios":"Inspection prices")}{navLink("/software-pricing","Software pricing")}{navLink("/founding-50","Founding 50")}
 </nav>
 <div className="hidden shrink-0 items-center gap-4 xl:flex"><LanguageSwitch/>{sign}<button type="button" onClick={book} className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-brand-800 px-4 text-sm font-semibold text-white hover:bg-brand-900">{ro?"Trimite o solicitare":es?"Consultar disponibilidad":"Make an enquiry"}<ArrowRight className="size-4"/></button></div>
 <button ref={trigger} type="button" aria-haspopup="dialog" aria-expanded={mobile} aria-controls="public-mobile-nav" aria-label={openLabel} onClick={openMobile} className="grid size-11 place-items-center rounded-xl text-brand-800 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-800 xl:hidden"><Menu aria-hidden="true"/></button>
 <dialog ref={dialog} id="public-mobile-nav" aria-label={navLabel}
  onCancel={event=>{event.preventDefault();closeMobile();trigger.current?.focus({preventScroll:true});}}
  onClose={()=>{if(!dialog.current?.open){restoreScroll();setMobile(false);}}}
  className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-[#17152d] p-0 text-white backdrop:bg-[#17152d] xl:hidden">
  <div className="mx-auto flex h-full max-w-2xl flex-col pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] sm:px-8">
   <div className="flex shrink-0 items-center justify-between gap-2 py-4">
    <Link href="/" onClick={close} aria-label="In360View — Home" className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdc89]"><Logo size={23} tone="light"/></Link>
    <LanguageSwitch tone="light"/>
    <div className="flex shrink-0 items-center gap-1 sm:gap-2">
     <button type="button" onClick={book} className="min-h-11 rounded-full bg-[#f0c971] px-3 text-xs font-bold text-[#17152d] hover:bg-[#ffdc89] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdc89] sm:px-5 sm:text-sm">{bookLabel}</button>
     <button ref={closeButton} type="button" aria-label={closeLabel} onClick={()=>{closeMobile();trigger.current?.focus({preventScroll:true});}} className="grid size-11 place-items-center rounded-full text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#ffdc89]"><X size={25} aria-hidden="true"/></button>
    </div>
   </div>
   <nav aria-label={navLabel} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 pb-4">
    {mobile&&<>{groups.map(g=><details key={g.id} className="group border-b border-white/20">
     <summary className={menuRow.replace("border-b border-white/20 ","")+" list-none cursor-pointer [&::-webkit-details-marker]:hidden"}>{g.label}<ChevronDown size={20} aria-hidden="true" className="shrink-0 group-open:rotate-180"/></summary>
     <div className="grid gap-0.5 pb-3">{g.items.map(i=><a key={i.href} href={i.href} onClick={close} className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-white/85 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#ffdc89]"><i.icon size={17} aria-hidden="true" className="shrink-0"/>{i.label}</a>)}</div>
    </details>)}
    {mobileLinks.map(([href,label])=><Link key={href} href={href} onClick={close} className={menuRow}>{label}</Link>)}</>}
   </nav>
   <div className="shrink-0 bg-[#17152d] pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
    {signLink("flex min-h-12 w-full items-center justify-center rounded-full border border-[#f0c971] px-4 text-sm font-semibold text-[#ffdc89] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffdc89]")}
   </div>
  </div>
 </dialog>
 </div></header>;
}
