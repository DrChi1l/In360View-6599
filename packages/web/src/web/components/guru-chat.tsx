import { useEffect,useRef,useState } from "react";
import { Link } from "wouter";
import { ArrowUp,ArrowUpRight,RotateCcw,X } from "lucide-react";
import { useLang } from "../lib/i18n";
import { FAQ } from "../lib/guru-faq";
import { guruReply,type GuruAction } from "../lib/guru-conversation";
import { GuruAvatar } from "./guru-avatar";

const COPY={
 en:{open:"Chat with Guru",close:"Close chat",title:"Guru",subtitle:"Your In360View guide",welcome:"How can I help?",intro:"Ask me about inspections, prices or bookings.",suggestions:"Suggested questions",hint:"Guided help · Please don't share personal details.",placeholder:"Type a message…",send:"Send message",label:"Your message",clear:"Start a new chat",prices:"View prices",book:"Make an enquiry",bookings:"Track a booking",contact:"Contact our team",short:["Services","Get a quote","How to enquire","Track booking","Check-out"]},
 es:{open:"Hablar con Guru",close:"Cerrar chat",title:"Guru",subtitle:"Su guía de In360View",welcome:"¿En qué puedo ayudarle?",intro:"Pregúnteme sobre inspecciones, precios o reservas.",suggestions:"Preguntas sugeridas",hint:"Ayuda guiada · No comparta datos personales.",placeholder:"Escriba un mensaje…",send:"Enviar mensaje",label:"Su mensaje",clear:"Iniciar un chat nuevo",prices:"Ver precios",book:"Consultar disponibilidad",bookings:"Consultar una reserva",contact:"Contactar con el equipo",short:["Servicios","Presupuesto","Reservar","Mis reservas","Inventario de salida"]}
};
type Turn={id:number;question:string;answer:string;actions:GuruAction[]};
export function GuruChat({onBook}:{onBook:()=>void}){
 const {lang}=useLang(),c=COPY[lang];
 const [open,setOpen]=useState(false),[turns,setTurns]=useState<Turn[]>([]),[question,setQuestion]=useState("");
 const nextId=useRef(0),thread=useRef<HTMLDivElement>(null),launcher=useRef<HTMLButtonElement>(null),closeButton=useRef<HTMLButtonElement>(null);
 const wasOpen=useRef(false);
 function close(){setOpen(false);}
 useEffect(()=>{
  if(open){wasOpen.current=true;closeButton.current?.focus({preventScroll:true});}
  else if(wasOpen.current){launcher.current?.focus({preventScroll:true});wasOpen.current=false;}
 },[open]);
 useEffect(()=>{if(open&&thread.current)thread.current.scrollTop=thread.current.scrollHeight;},[open,turns]);
 useEffect(()=>{if(!open)return;const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();setOpen(false);}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key);},[open]);
 function send(value:string,index?:number){
  const clean=value.trim();if(!clean||clean.length>500)return;
  const reply=guruReply(clean,lang,index);
  const id=++nextId.current;
  setTurns(previous=>[...previous,{id,question:clean,answer:reply.text,actions:reply.actions}].slice(-40));setQuestion("");
 }
 function action(a:GuruAction){
  const style="inline-flex min-h-8 items-center gap-1 rounded-lg border border-brand-100 bg-white px-2.5 py-1.5 text-xs font-medium text-brand-800 hover:bg-brand-50";
  if(a==="book")return <button key={a} type="button" className={style} onClick={()=>{close();onBook();}}>{c.book}<ArrowUpRight className="size-3"/></button>;
  return <Link key={a} href={a==="prices"?"/prices":a==="bookings"?"/my-bookings":"/contact"} className={style} onClick={close}>{c[a]}<ArrowUpRight className="size-3"/></Link>;
 }
 return <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 z-30 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-3 sm:right-5">
  {open&&<section id="guru-chat-panel" aria-label={c.open} className="flex h-[min(560px,calc(100dvh-96px-env(safe-area-inset-bottom)))] w-[380px] max-w-full flex-col overflow-hidden rounded-[24px] border border-ink-100 bg-white shadow-[0_18px_70px_-18px_rgba(11,3,51,.35)]">
   <header className="flex shrink-0 items-center gap-3 border-b border-ink-100 bg-white px-4 py-3.5">
    <GuruAvatar className="size-11 shrink-0"/>
    <div className="min-w-0 flex-1"><h2 className="text-base font-semibold leading-tight text-brand-900">{c.title}</h2><p className="mt-0.5 text-[11px] text-ink-500">{c.subtitle}</p></div>
    {turns.length>0&&<button type="button" title={c.clear} aria-label={c.clear} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-brand-50 hover:text-brand-800" onClick={()=>{setTurns([]);setQuestion("");}}><RotateCcw className="size-4"/></button>}
    <button ref={closeButton} type="button" aria-label={c.close} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-brand-50 hover:text-brand-800" onClick={close}><X className="size-5"/></button>
   </header>
   <div ref={thread} role="log" aria-live="polite" aria-relevant="additions" className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-white px-4 py-5">
    {turns.length===0?<div className="flex h-full flex-col items-center justify-center px-5 pb-3 text-center">
      <GuruAvatar className="size-14"/>
      <h3 className="mt-4 text-base font-semibold tracking-tight text-brand-900">{c.welcome}</h3>
      <p className="mt-1.5 max-w-[220px] text-xs leading-relaxed text-ink-500">{c.intro}</p>
    </div>:<div className="space-y-5">{turns.map(t=><div key={t.id} className="space-y-3">
      <div className="flex justify-end"><p className="max-w-[86%] whitespace-pre-wrap break-words rounded-[18px] rounded-br-md bg-brand-800 px-3.5 py-2.5 text-[13px] leading-relaxed text-white">{t.question}</p></div>
      <div className="flex items-start gap-2"><GuruAvatar className="mt-0.5 size-7 shrink-0"/><div className="min-w-0 max-w-[90%]"><p className="mb-1 pl-1 text-[10px] font-semibold text-ink-500">Guru</p><p className="whitespace-pre-wrap break-words rounded-[18px] rounded-tl-md bg-brand-50 px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-900">{t.answer}</p>{t.actions.length>0&&<div className="mt-2 flex flex-wrap gap-1.5">{t.actions.map(action)}</div>}</div></div>
    </div>)}</div>}
   </div>
   <div className="shrink-0 border-t border-ink-100 bg-white px-3.5 pb-3 pt-2.5">
    <div aria-label={c.suggestions} className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1 text-[11px]">
      {c.short.map((label,i)=><button key={i} type="button" title={FAQ[lang][i][0]} onClick={()=>send(FAQ[lang][i][0],i)} className="shrink-0 rounded-full border border-ink-200 bg-white px-2.5 py-1.5 font-medium text-brand-800 hover:border-brand-500 hover:bg-brand-50">{label}</button>)}
    </div>
    <form onSubmit={e=>{e.preventDefault();send(question);}} className="flex items-center gap-2 rounded-[18px] border border-ink-200 bg-canvas p-1.5 pl-3 focus-within:border-brand-500">
      <input aria-label={c.label} placeholder={c.placeholder} value={question} maxLength={500} autoComplete="off" onChange={e=>setQuestion(e.target.value)} className="min-w-0 flex-1 bg-transparent py-2 text-base text-ink-900 outline-none placeholder:text-ink-500 sm:text-sm"/>
      <button type="submit" aria-label={c.send} disabled={!question.trim()} className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-800 text-white transition-colors hover:bg-brand-700 disabled:bg-ink-200 disabled:text-ink-500"><ArrowUp className="size-5"/></button>
    </form>
    <p className="mt-2 text-center text-[10px] leading-relaxed text-ink-500">{c.hint}</p>
   </div>
  </section>}
  <button ref={launcher} type="button" aria-label={open?c.close:c.open} aria-expanded={open} aria-controls={open?"guru-chat-panel":undefined} onClick={()=>setOpen(v=>!v)} className="flex h-14 items-center gap-2 rounded-full border border-white/15 bg-brand-900 p-1.5 pr-4 text-sm font-semibold text-white shadow-lg hover:bg-brand-800">
   {open?<span className="grid size-11 place-items-center rounded-full bg-white/10"><X className="size-5"/></span>:<GuruAvatar className="size-11"/>}<span>{open?c.close:"Guru"}</span>
  </button>
 </div>;
}
