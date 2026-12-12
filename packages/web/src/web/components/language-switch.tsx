import { PUBLIC_UK_ONLY } from "../lib/public-market";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Check } from "lucide-react";
import { LANGS, useLang, type Language } from "../lib/i18n";
import { cn } from "@/lib/utils";
const LABEL:Record<Language,{short:string;name:string}>={en:{short:"EN",name:"English"},ro:{short:"RO",name:"Română"},es:{short:"ES",name:"Español"}};
function Flag({language}:{language:Language}){
 return <svg aria-hidden="true" viewBox="0 0 60 36" className="h-[15px] w-[25px] shrink-0 overflow-hidden rounded-[2px] ring-1 ring-black/10">
 {language==="ro"?<><path fill="#002B7F" d="M0 0h20v36H0z"/><path fill="#FCD116" d="M20 0h20v36H20z"/><path fill="#CE1126" d="M40 0h20v36H40z"/></>:language==="es"?<><path fill="#AA151B" d="M0 0h60v36H0z"/><path fill="#F1BF00" d="M0 9h60v18H0z"/></>:<><path fill="#012169" d="M0 0h60v36H0z"/><path stroke="#fff" strokeWidth="7" d="M0 0l60 36M60 0L0 36"/><path stroke="#C8102E" strokeWidth="3" d="M0 0l60 36M60 0L0 36"/><path stroke="#fff" strokeWidth="12" d="M30 0v36M0 18h60"/><path stroke="#C8102E" strokeWidth="7" d="M30 0v36M0 18h60"/></>}
 </svg>;
}
export function LanguageSwitch({tone="dark",className}:{tone?:"dark"|"light";className?:string}){
 const {language,setLang}=useLang();const [open,O]=useState(false);const ref=useRef<HTMLDivElement>(null);const trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))O(false);};const esc=(e:KeyboardEvent)=>{if(e.key==="Escape"){O(false);trigger.current?.focus();}};document.addEventListener("pointerdown",outside);document.addEventListener("keydown",esc);return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",esc);};},[open]);
 if(PUBLIC_UK_ONLY) return null;
 return <div ref={ref} className={cn("relative inline-flex shrink-0",className)}><button ref={trigger} type="button" aria-label={language==="ro"?"Alege limba":language==="es"?"Elegir idioma":"Choose language"} aria-expanded={open} onClick={()=>O(v=>!v)} className={cn("flex h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold",tone==="dark"?"border-ink-200 bg-white text-ink-700":"border-white/20 bg-white/5 text-white")}><Flag language={language}/>{LABEL[language].short}<ChevronDown className={cn("size-3.5",open&&"rotate-180")}/></button>
 {open&&<div className="absolute right-0 top-full z-[70] mt-2 min-w-[165px] rounded-xl border border-ink-200 bg-white p-1.5 text-ink-900 shadow-xl">{LANGS.map(l=><button key={l} type="button" lang={l} aria-pressed={language===l} onClick={()=>{setLang(l);O(false);trigger.current?.focus();}} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2.5 text-left text-sm hover:bg-brand-50 focus-visible:bg-brand-50"><Flag language={l}/><span className="font-semibold">{LABEL[l].short}</span><span className="flex-1">{LABEL[l].name}</span>{language===l&&<Check className="size-4 text-brand-800"/>}</button>)}</div>}</div>;
}
