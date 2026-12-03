import { useEffect, useRef, useState } from "react";
import { decemberOfferActive } from "../../api/lib/december-offer";
import { NaturalSnow } from "./natural-snow";

/** Only decorative overlays on the existing homepage photograph. */
export function isChristmasSeason(now = new Date()) {
  const month = now.getUTCMonth(), day = now.getUTCDate();
  return (month === 10 && day === 30) || month === 11 || (month === 0 && day <= 6);
}
/** Soft interior lighting placed inside the original window glass, not over roofs.
 * Match the original photograph's centre-cover crop. Preserve its visible texture.
 */
const litWindows = [
  { delay:.45, panes:["211,384 272,391 273,462 211,461","211,478 272,481 273,552 211,550"] },
  { delay:1.25, panes:["367,435 392,438 391,516 367,513","367,528 391,529 391,603 367,600"] },
  { delay:2.05, panes:["501,486 547,482 547,546 501,547","501,558 547,558 547,646 501,650"] },
  { delay:2.85, panes:["705,553 743,552 743,589 705,588","705,599 744,600 744,676 706,675"] },
  { delay:3.65, panes:["803,602 836,600 836,633 803,634","803,644 836,643 836,732 803,732"] },
  { delay:4.45, panes:["997,663 1016,661 1016,704 997,705","997,713 1015,714 1015,752 997,752"] },
];
function StreetLights(){
 return <svg className="christmas-street-lights" viewBox="0 0 1488 992" preserveAspectRatio="xMidYMid slice" focusable="false" fill="none">
   <defs>
     <radialGradient id="in360-warm-glass" cx=".48" cy=".38" r=".69">
       <stop offset="0" stopColor="#ffe5bd" stopOpacity=".86"/>
       <stop offset=".4" stopColor="#ffd59b" stopOpacity=".59"/>
       <stop offset=".78" stopColor="#e9ac68" stopOpacity=".10"/>
       <stop offset="1" stopColor="#e9ac68" stopOpacity="0"/>
     </radialGradient>
     <filter id="in360-glass-feather" x="-30%" y="-20%" width="160%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
   </defs>
   {litWindows.map((h,i)=><g key={i} className="christmas-house-lights" style={{animationDelay:`${h.delay}s`}}>
     {h.panes.map((p,j)=><polygon key={j} points={p} fill="url(#in360-warm-glass)" filter="url(#in360-glass-feather)" />)}
   </g>)}
 </svg>;
}

/** Fine evergreen swags with individually spaced, softly glowing coloured bulbs. */
function Garlands(){
 const colours=["#ffcc77","#e76c76","#9dd9c5","#90b9ff","#f1a5d2"];
 return <svg className="christmas-garlands" viewBox="0 0 1200 94" preserveAspectRatio="xMidYMin slice" focusable="false" aria-hidden="true">
 <defs><linearGradient id="evergreen" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#526b51"/><stop offset="1" stopColor="#132c23"/></linearGradient></defs>
 {Array.from({length:6},(_,i)=><g key={i} transform={`translate(${i*200} 0)`}>
 <path d="M-10 4 Q100 81 210 4" fill="none" stroke="#102a22" strokeWidth="10"/>
 <path d="M-10 4 Q100 81 210 4" fill="none" stroke="url(#evergreen)" strokeWidth="14" strokeLinecap="round"/>
 {Array.from({length:25},(_,j)=>{const x=j*8.5-2,t=x/200,y=4+146*t*(1-t);return <g key={j} strokeLinecap="round"><path d={`M${x} ${y} l-10 -10 m10 10 l8 -12 m-8 12 l-11 7 m11 -7 l12 5`} stroke={j%2?"#426449":"#274b37"} strokeWidth="2.8"/></g>})}
 <path d="M-5 9 Q100 88 205 9" fill="none" stroke="#8d9a70" strokeWidth=".9"/>
 {Array.from({length:9},(_,j)=>{const x=6+j*23,t=x/200,y=11+150*t*(1-t),c=colours[(i*3+j)%colours.length];return <g key={j} className="christmas-bulb" style={{animationDelay:`${-(i+j)*.61}s`}}><path d={`M${x} ${y-4}v5`} stroke="#b6af90" strokeWidth="1.5"/><circle cx={x} cy={y+2} r="7" fill={c} opacity=".16"/><circle cx={x} cy={y+2} r="3.2" fill={c} style={{filter:`drop-shadow(0 0 4px ${c})`}}/><circle cx={x-0.8} cy={y+.8} r=".9" fill="#fff" opacity=".7"/></g>})}
 </g>)}
 </svg>;
}
function GiftArt(){return <svg viewBox="0 0 100 84" className="christmas-gift-art" aria-hidden="true" fill="none">
 <defs><linearGradient id="gift-box" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#355b4b"/><stop offset="1" stopColor="#102c24"/></linearGradient><linearGradient id="gift-ribbon" x1="0" x2="1"><stop stopColor="#a57a38"/><stop offset=".45" stopColor="#f4dc9e"/><stop offset="1" stopColor="#b78c49"/></linearGradient></defs>
 <path d="M50 25C19 22 17 1 35 9c7 3 11 10 15 16C77 22 83 1 65 9c-7 3-11 10-15 16Z" stroke="url(#gift-ribbon)" strokeWidth="4" strokeLinejoin="round"/>
 <rect x="17" y="34" width="66" height="45" rx="3" fill="url(#gift-box)" stroke="#c9a86a" strokeWidth="1"/>
 <rect x="12" y="25" width="76" height="14" rx="3" fill="#426751" stroke="#d6b67d" strokeWidth="1"/>
 <path d="M44 25h12v54H44z" fill="url(#gift-ribbon)"/><path d="M18 51h25m14 0h25" stroke="#b4c2a8" opacity=".15"/>
 </svg>;}
export function DecemberGift({spanish=false,onBook}:{spanish?:boolean;onBook:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 if(!decemberOfferActive())return null;
 const close=()=>dialog.current?.close();
 return <div className="christmas-gift-wrap">
 <button ref={trigger} type="button" className="christmas-gift-trigger" onClick={()=>dialog.current?.showModal()} aria-haspopup="dialog"><GiftArt/><span>{spanish?"Descubre tu oferta de diciembre":"Unwrap your December offer"}</span></button>
 <dialog ref={dialog} className="christmas-offer-dialog" aria-labelledby="december-offer-title" onClose={()=>trigger.current?.focus()} onClick={e=>{if(e.target===e.currentTarget)close();}}>
 <div className="christmas-offer-panel"><button type="button" className="christmas-offer-close" onClick={close} aria-label={spanish?"Cerrar":"Close"}>×</button><GiftArt/>
 <p className="christmas-offer-kicker">{spanish?"Una oferta especial":"A little Christmas gift from In360View"}</p>
 <h2 id="december-offer-title">{spanish?"50% de descuento":"50% off"}</h2>
 <p className="christmas-offer-copy">{spanish?"Tu primer inventario de cualquier tipo con nosotros.":"Your first inventory of any kind with us."}</p>
 <p className="christmas-offer-terms">{spanish?"Solicita tu reserva durante diciembre de 2026. Oferta para nuevos clientes de inventario; confirmaremos los requisitos al reservar.":"Request your booking during December 2026. First-inventory eligibility will be confirmed when we arrange your booking."}</p>
 <button type="button" className="christmas-offer-book" onClick={()=>{close();onBook();}}>{spanish?"Reservar con la oferta":"Book with this offer"} <span aria-hidden="true">→</span></button>
 </div></dialog>
 </div>;
}
export function ChristmasHeroDecor({spanish=false}:{spanish?:boolean}){
 const [reduced,setReduced]=useState(()=>typeof window!=="undefined"&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
 const [choice,setChoice]=useState<boolean|null>(null);
 useEffect(()=>{
   const mq=window.matchMedia("(prefers-reduced-motion: reduce)");
   const update=()=>setReduced(mq.matches);
   update();
   if(mq.addEventListener){mq.addEventListener("change",update);return()=>mq.removeEventListener("change",update);}
   mq.addListener(update);return()=>mq.removeListener(update);
 },[]);
 if(!isChristmasSeason())return null;
 const enabled=choice??!reduced;
 return <>
  <div aria-hidden="true" className="christmas-hero-decor" data-motion={enabled?"on":"off"}>
   <StreetLights />
   <Garlands/>
   <NaturalSnow animated={enabled}/>
  </div>
  <button type="button" className="christmas-motion-toggle" onClick={()=>setChoice(!enabled)} aria-pressed={enabled} aria-label={spanish?(enabled?"Pausar animación navideña":"Activar animación navideña"):(enabled?"Pause Christmas animation":"Play Christmas animation")}>
   <span aria-hidden="true">{enabled?"Ⅱ":"▶"}</span> {spanish?(enabled?"Pausar animación":"Activar animación"):(enabled?"Pause animation":"Play animation")}
  </button>
 </>;
}
