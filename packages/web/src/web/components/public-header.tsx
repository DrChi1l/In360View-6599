import { useCallback,useEffect,useRef,useState } from "react";
import { Link,useLocation } from "wouter";
import { ChevronDown,Menu,X,ArrowRight,ClipboardList,FileText,MapPin,Building2,House,UserRound,Search,Laptop } from "lucide-react";
import { PublicHomeLink } from "./public-home-link";
import { Logo } from "./logo";
import { LanguageSwitch } from "./language-switch";
import { useLang } from "../lib/i18n";
import { DecemberGift } from "./christmas";

export function PublicHeader({onBook,onSignIn,onDecemberOffer}:{onBook:()=>void;onSignIn?:()=>void;onDecemberOffer?:()=>void}){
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
  theme.name="theme-color";theme.content="#ffffff";
  document.head.prepend(theme);
  return ()=>theme.remove();
 },[mobile]);
 const landingAnchor=(id:string)=>`${location==="/"||location==="/welcome"?"":"/welcome"}#${id}`;
 const softwareHref=landingAnchor("software");
 const softwareLabel=ro?"Descoperă software-ul":es?"Explorar el software":"Explore the software";
 const groups=[{id:"services",label:ro?"Servicii":es?"Servicios":"Services",items:[
 {href:landingAnchor("services"),label:ro?"Inventariere și inspecții":es?"Inventarios e inspecciones":"Inventories & inspections",icon:ClipboardList},
 {href:"/sample-reports",label:ro?"Exemple de rapoarte":es?"Ejemplos de informes":"Sample reports",icon:FileText},
 {href:"/areas",label:ro?"Zone deservite":es?"Zonas de cobertura":"Areas we cover",icon:MapPin},
 {href:landingAnchor("faq"),label:ro?"Întrebări frecvente":es?"Preguntas frecuentes":"Inventory FAQs",icon:FileText}
 ]},{id:"solutions",label:ro?"Soluții":es?"Soluciones":"Solutions",items:[
 {href:softwareHref,label:softwareLabel,icon:Laptop},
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
 const menuRow="flex min-h-11 w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left text-[15px] font-semibold text-ink-900 hover:bg-brand-50 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-brand-800";
 const sectionLabel="mb-1 px-2 text-[11px] font-bold uppercase tracking-[.14em] text-ink-600";
 const menuSubmenu=(g:(typeof groups)[number],label=g.label)=><details className="group">
  <summary className={menuRow+" list-none cursor-pointer [&::-webkit-details-marker]:hidden"}>{label}<ChevronDown size={17} aria-hidden="true" className="shrink-0 text-ink-500 group-open:rotate-180"/></summary>
  <div className="ml-2 grid gap-0.5 border-l border-brand-100 pb-2 pl-2">{g.items.map(i=><a key={i.href} href={i.href} onClick={close} className="flex min-h-11 items-center gap-2.5 rounded-md px-3 py-2 text-sm text-ink-700 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-800"><i.icon size={16} aria-hidden="true" className="shrink-0 text-brand-800"/>{i.label}</a>)}</div>
 </details>;
 const mobileLink=(href:string,label:string)=><a href={href} onClick={close} className={menuRow}>{label}</a>;
 return <header ref={ref} className="sticky top-0 z-40 border-b border-ink-100 bg-white">
 <div className="relative mx-auto flex min-h-[76px] max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-5">
 <PublicHomeLink onNavigate={close} className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"><Logo size={26} withTagline/></PublicHomeLink>
 <nav aria-label={ro?"Navigare principală":es?"Navegación principal":"Main navigation"} className="hidden items-center gap-1 xl:flex">
 {groups.map(g=><div className="relative" key={g.id}><button type="button" aria-expanded={open===g.id} aria-controls={"public-nav-"+g.id} onClick={()=>setOpen(open===g.id?null:g.id)} className="flex items-center gap-1 rounded-lg px-2.5 py-2.5 text-sm font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-800">{g.label}<ChevronDown className={"size-3.5 transition-transform "+(open===g.id?"rotate-180":"")}/></button>
 {open===g.id&&<div id={"public-nav-"+g.id} className="absolute left-0 top-full z-50 mt-3 w-64 rounded-2xl border border-ink-100 bg-white p-2 shadow-xl">{g.items.map(i=><a key={i.href} href={i.href} onClick={close} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-800"><i.icon className="size-4 shrink-0 text-brand-800"/>{i.label}</a>)}</div>}</div>)}
 {navLink("/technology",ro?"Tehnologie":es?"Tecnología":"Technology")}{navLink("/prices",ro?"Tarife":es?"Precios":"Inspection prices")}{navLink("/software-pricing","Software pricing")}{navLink("/founding-50","Founding 50")}
 </nav>
 <div className="flex shrink-0 items-center gap-1 sm:gap-2 xl:gap-3">{onDecemberOffer&&<DecemberGift spanish={es} onBook={()=>{close();onDecemberOffer();}}/>}<div className="hidden items-center gap-3 xl:flex"><LanguageSwitch/>{sign}<button type="button" onClick={book} className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-brand-800 px-4 text-sm font-semibold text-white hover:bg-brand-900">{ro?"Trimite o solicitare":es?"Consultar disponibilidad":"Make an enquiry"}<ArrowRight className="size-4"/></button></div>
 <button ref={trigger} type="button" aria-haspopup="dialog" aria-expanded={mobile} aria-controls="public-mobile-nav" aria-label={openLabel} onClick={openMobile} className="grid size-11 place-items-center rounded-xl text-brand-800 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-800 xl:hidden"><Menu aria-hidden="true"/></button>
 </div>
 <dialog ref={dialog} id="public-mobile-nav" aria-label={navLabel}
  onCancel={event=>{event.preventDefault();closeMobile();trigger.current?.focus({preventScroll:true});}}
  onClose={()=>{if(!dialog.current?.open){restoreScroll();setMobile(false);}}}
  className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain border-0 bg-white p-0 text-ink-900 backdrop:bg-white xl:hidden">
  <div data-in360-mobile-menu="grouped" className="mx-auto max-w-xl pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] sm:px-8">
   <div className="flex items-center justify-between gap-3 border-b border-ink-100 py-3.5">
    <PublicHomeLink onNavigate={close} className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"><Logo size={25}/></PublicHomeLink>
    <div className="flex items-center gap-2">
     <LanguageSwitch/>
     <button ref={closeButton} type="button" aria-label={closeLabel} onClick={()=>{closeMobile();trigger.current?.focus({preventScroll:true});}} className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-900 hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-brand-800"><X size={21} aria-hidden="true"/></button>
    </div>
   </div>
   <nav aria-label={navLabel} className="pt-4">
    {mobile&&<>
     <section aria-labelledby="mobile-menu-inspections">
      <h2 id="mobile-menu-inspections" className={sectionLabel}>{ro?"Inspecții":es?"Inspecciones":"Inspection services"}</h2>
      {menuSubmenu({...groups[0]!,items:[...groups[0]!.items,...groups[1]!.items.filter(item=>item.href==="/my-bookings")]})}
      {mobileLink("/prices",ro?"Tarife":es?"Precios de inspección":"Inspection prices")}
     </section>
     <section aria-labelledby="mobile-menu-software" className="mt-3 border-t border-ink-100 pt-4">
      <h2 id="mobile-menu-software" className={sectionLabel}>{ro?"Software":es?"Software":"Inventory software"}</h2>
      {mobileLink(softwareHref,softwareLabel)}
      {mobileLink("/software-pricing","Software pricing")}
      {mobileLink("/founding-50","Founding 50")}
      {menuSubmenu({...groups[1]!,items:groups[1]!.items.filter(item=>item.href!=="/my-bookings"&&item.href!==softwareHref)},ro?"Soluții":es?"Soluciones":"Who it’s for")}
      {mobileLink("/technology",ro?"Tehnologie":es?"Tecnología":"Technology")}
     </section>
    </>}
   </nav>
   <div className="mt-3 border-t border-ink-100 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
    <div className="grid grid-cols-[1.25fr_1fr] gap-2.5">
     <button type="button" onClick={book} className="min-h-12 rounded-lg bg-brand-800 px-3 text-sm font-semibold leading-tight text-white hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800">{bookLabel}</button>
     {signLink("flex min-h-12 items-center justify-center rounded-lg border border-ink-200 px-3 text-sm font-semibold text-brand-900 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800")}
    </div>
    <a href="/contact" onClick={close} className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-medium text-ink-700 hover:text-brand-800 focus-visible:outline-2 focus-visible:outline-brand-800">{ro?"Contact":es?"Contacto":"Contact"}<ArrowRight size={14} aria-hidden="true"/></a>
   </div>
  </div>
 </dialog>
 </div></header>;
}
