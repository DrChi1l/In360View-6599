import { useEffect, useState } from "react";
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
       <stop offset="0" stopColor="#ffe5bd" stopOpacity=".48"/>
       <stop offset=".4" stopColor="#ffd59b" stopOpacity=".32"/>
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

/** Full-colour Santa and his four reindeer, with warm highlights. */
function SantaSleigh(){
 return <svg viewBox="0 0 560 135" className="christmas-sleigh-art" fill="none" focusable="false">
  <g stroke="#f5d18a" strokeWidth="1.6" opacity=".9">
    <path d="M130 78 Q205 89 260 58 T390 46 T530 33"/>
    <path d="M130 83 Q205 94 260 63 T390 51 T530 38"/>
  </g>
  <g className="christmas-sleigh-santa">
    <path d="M23 68Q14 49 25 40L48 46 63 77Z" fill="#d8b27a" stroke="#775234" strokeWidth="2"/>
    <path d="M31 37l15 5 6 13-22-4z" fill="#c59c64"/>
    <rect x="34" y="58" width="19" height="17" rx="2" fill="#24705b"/><path d="M43 58v17m-9-8h19" stroke="#efd08f" strokeWidth="3"/>
    <path d="M54 78Q47 56 59 42Q77 30 91 40Q107 50 112 78Z" fill="#b92538" stroke="#7b1526" strokeWidth="2"/>
    <path d="M56 67Q81 75 107 66" stroke="#302027" strokeWidth="8"/><rect x="80" y="66" width="10" height="8" rx="1" fill="#d8b477"/>
    <path d="M57 44Q68 54 75 57" stroke="#fff9ec" strokeWidth="5" strokeLinecap="round"/>
    <path d="M75 58Q89 48 105 62L123 68" stroke="#b92538" strokeWidth="11" strokeLinecap="round"/><path d="M120 68l8 2" stroke="#f7f3e7" strokeWidth="8" strokeLinecap="round"/>
    <circle cx="80" cy="28" r="14" fill="#efc19d"/>
    <path d="M67 27Q58 38 66 47Q69 53 76 54L83 60Q96 53 96 37L90 32Q83 39 75 33Z" fill="#fff9ec"/>
    <path d="M78 35Q85 31 92 35" stroke="#fff9ec" strokeWidth="5" strokeLinecap="round"/><circle cx="92" cy="30" r="3.7" fill="#e6a57f"/>
    <path d="M63 23Q61 10 71 4Q82-3 93 7L108 19Q93 14 91 24Z" fill="#d23342" stroke="#861d2e" strokeWidth="1.5"/>
    <path d="M64 25Q79 20 96 25" stroke="#fff9ec" strokeWidth="7" strokeLinecap="round"/><circle cx="105" cy="21" r="5" fill="#fff9ec"/><circle cx="87" cy="29" r="1.5" fill="#39272a"/>
    <path d="M12 68Q37 87 60 74L116 74Q135 75 141 59Q149 80 132 96Q93 108 40 98Q19 93 12 68Z" fill="#b72a39" stroke="#f0c775" strokeWidth="3"/>
    <path d="M20 80Q70 101 132 84" stroke="#e6ad62" strokeWidth="2"/>
    <path d="M42 100l-4 12m76-13 4 13M12 112Q27 123 73 121L132 121Q154 119 155 106" stroke="#f2cf88" strokeWidth="4" strokeLinecap="round"/>
  </g>
  {[0,1,2,3].map(i=><g key={i} transform={`translate(${164+i*93} ${27-i*5}) scale(.82)`}>
    <path d="M13 41Q0 25 3 22Q14 26 19 34" fill="#b78b66" stroke="#573e35" strokeWidth="1.8"/>
    <ellipse cx="36" cy="41" rx="27" ry="13" transform="rotate(-10 36 41)" fill="#a77b55" stroke="#573e35" strokeWidth="1.8"/>
    <path d="M48 39Q52 24 60 12L71 17 64 39Z" fill="#a77b55" stroke="#573e35" strokeWidth="1.8"/>
    <path d="M58 15l-6-12 13 7" fill="#ae805a" stroke="#573e35" strokeWidth="1.6"/>
    <path d="M60 12Q72 4 80 15L88 20Q87 28 72 26L63 23Z" fill="#b88a65" stroke="#573e35" strokeWidth="1.8"/>
    <circle cx="76" cy="16" r="1.8" fill="#29252a"/><circle cx="87" cy="21" r={i===3?3.5:2.5} fill={i===3?"#f14d50":"#352a2b"}/>
    <path d="M64 9L60-2 51-13M60-2l8-10M55-7l-9 0M73 9L75-4 83-15M75-4l-7-8M80-10l9 0" stroke="#e1c49a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M57 28l12 6" stroke="#c82e40" strokeWidth="5"/><circle cx="63" cy="35" r="3" fill="#f3ce7f"/>
    <g className="christmas-reindeer-legs" stroke="#a77b55" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 48L7 59 -8 53M28 49l-2 14-13 5M48 46l16 11 13-6M54 44l12 4 14-8"/>
    </g>
    <path d="M-8 53l-4-1M13 68l-4 2M77 51l5-2M80 40l4-2" stroke="#49352b" strokeWidth="4" strokeLinecap="round"/>
    <path d="M16 34Q34 30 50 34" stroke="#e8c088" strokeWidth="1.5"/>
  </g>)}
 </svg>;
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
   <div className="christmas-flight"><span className="christmas-sleigh-trail"/><SantaSleigh/></div>
   <NaturalSnow animated={enabled}/>
  </div>
  <button type="button" className="christmas-motion-toggle" onClick={()=>setChoice(!enabled)} aria-pressed={enabled} aria-label={spanish?(enabled?"Pausar animación navideña":"Activar animación navideña"):(enabled?"Pause Christmas animation":"Play Christmas animation")}>
   <span aria-hidden="true">{enabled?"Ⅱ":"▶"}</span> {spanish?(enabled?"Pausar animación":"Activar animación"):(enabled?"Pause animation":"Play animation")}
  </button>
 </>;
}
