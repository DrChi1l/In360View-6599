import { useEffect, useId, useRef, useState } from "react";
import { decemberOfferActive } from "../../api/lib/december-offer";
import { NaturalSnow } from "./natural-snow";

/** Only decorative overlays on the existing homepage photograph. */
export function isChristmasSeason(now = new Date()) {
  const month = now.getUTCMonth(), day = now.getUTCDate();
  return (month === 10 && day === 30) || month === 11 || (month === 0 && day <= 6);
}
/** Real festive UK street photography; no artificial window or garland overlays. */
const FESTIVE_SOURCE="https://upload.wikimedia.org/wikipedia/commons/5/51/Charing%2C_Kent_High_Street_at_night%2C_with_Christmas_lights.jpg";
/** Paired day/night photographs load before the transition starts. Keep the previous
 * seasonal scene as a fallback until both local assets have been added. */
export function ChristmasStreet(){
 const [ready,setReady]=useState(false);
 const [source,setSource]=useState("/images/christmas-street.webp");
 const [failed,setFailed]=useState(false);
 const [loaded,setLoaded]=useState(false);
 useEffect(()=>{
   let active=true;
   const preload=(src:string)=>new Promise<boolean>(resolve=>{const img=new Image();img.onload=()=>resolve(true);img.onerror=()=>resolve(false);img.src=src;});
   Promise.all([preload("/images/christmas-day.webp"),preload("/images/christmas-night.webp")]).then(results=>{if(active&&results.every(Boolean))setReady(true);});
   return()=>{active=false;};
 },[]);
 const fallback=()=>{if(source!==FESTIVE_SOURCE)setSource(FESTIVE_SOURCE);else setFailed(true);};
 if(ready)return <div className="christmas-street-scene christmas-paired-scene" data-loaded="yes" aria-hidden="true">
   <img src="/images/christmas-day.webp" className="christmas-paired-day" alt="" fetchPriority="high"/>
   <img src="/images/christmas-night.webp" className="christmas-paired-night" alt="" fetchPriority="high"/>
 </div>;
 if(failed)return null;
 return <>
 <div className="christmas-street-scene" data-loaded={loaded?"yes":"no"} aria-hidden="true">
  <img src={source} onLoad={()=>setLoaded(true)} onError={fallback} className="christmas-street-dusk" alt="" fetchPriority="high"/>
  {loaded&&<img src={source} className="christmas-street-evening" alt=""/>}
 </div>
 {loaded&&<span className="christmas-photo-credit"><a href="https://commons.wikimedia.org/wiki/File:Charing,_Kent_High_Street_at_night,_with_Christmas_lights.jpg" target="_blank" rel="noreferrer">Christmas street photo: Logan Palmer-Harris</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a> · colour/lighting effects</span>}
 </>;
}
function GiftArt(){
 const id=useId().replace(/:/g,"");
 return <svg viewBox="0 0 200 178" className="christmas-gift-art" aria-hidden="true" fill="none">
 <defs>
 <linearGradient id={id+"front"} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#34316a"/><stop offset=".4" stopColor="#18134c"/><stop offset="1" stopColor="#0d092c"/></linearGradient>
 <linearGradient id={id+"side"} x1="0" x2="1" y1="0" y2="1"><stop stopColor="#171342"/><stop offset="1" stopColor="#080820"/></linearGradient>
 <linearGradient id={id+"gold"} x1="0" x2="1" y1="0" y2=".4"><stop stopColor="#a97b35"/><stop offset=".25" stopColor="#d5b06d"/><stop offset=".52" stopColor="#fff0bf"/><stop offset=".8" stopColor="#d4ac5e"/><stop offset="1" stopColor="#a97b35"/></linearGradient>
 <linearGradient id={id+"lid"} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fdfbf7"/><stop offset="1" stopColor="#d8d9e5"/></linearGradient>
 <radialGradient id={id+"glow"}><stop stopColor="#e7c78c" stopOpacity=".30"/><stop offset="1" stopColor="#e7c78c" stopOpacity="0"/></radialGradient>
 </defs>
 <ellipse cx="100" cy="148" rx="94" ry="30" fill={`url(#${id}glow)`}/>
 <path d="M35 71L133 79V162L35 149Z" fill={`url(#${id}front)`} stroke="#c5a56d" strokeOpacity=".65"/>
 <path d="M133 79L171 58V143L133 162Z" fill={`url(#${id}side)`} stroke="#b59a63" strokeOpacity=".55"/>
 <path d="M81 75L98 76V157L81 155Z" fill={`url(#${id}gold)`}/>
 <path d="M149 70L159 64V149L149 155Z" fill={`url(#${id}gold)`}/>
 <path d="M28 53L66 32L177 45L138 68Z" fill={`url(#${id}lid)`} stroke="#e6d5af"/>
 <path d="M28 53L138 68V87L28 72Z" fill="#faf8f4" stroke="#d7c7a8"/>
 <path d="M138 68L177 45V65L138 87Z" fill="#d4d4e0" stroke="#d2bc91"/>
 <path d="M77 60L96 63V82L77 79Z" fill={`url(#${id}gold)`}/>
 <path d="M77 60L117 38L135 40L96 63Z" fill={`url(#${id}gold)`}/>
 <path d="M48 42L158 57L168 51L57 37Z" fill={`url(#${id}gold)`}/>
 <path d="M100 48C74 42 45 13 65 9C79 6 92 25 100 48C117 14 140 5 150 15C159 26 128 45 100 48Z" stroke={`url(#${id}gold)`} strokeWidth="7" strokeLinejoin="round"/>
 <path d="M100 46Q90 62 65 64M101 46Q124 56 141 53" stroke={`url(#${id}gold)`} strokeWidth="5" strokeLinecap="round"/>
 <ellipse cx="100" cy="47" rx="7" ry="5" fill={`url(#${id}gold)`}/>
 <path d="M45 95L72 99M45 101L65 104" stroke="#f4deb2" strokeOpacity=".38" strokeWidth="1.2"/>
 </svg>;
}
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

   <NaturalSnow animated={enabled}/>
  </div>
  <button type="button" className="christmas-motion-toggle" onClick={()=>setChoice(!enabled)} aria-pressed={enabled} aria-label={spanish?(enabled?"Pausar animación navideña":"Activar animación navideña"):(enabled?"Pause Christmas animation":"Play Christmas animation")}>
   <span aria-hidden="true">{enabled?"Ⅱ":"▶"}</span> {spanish?(enabled?"Pausar animación":"Activar animación"):(enabled?"Pause animation":"Play animation")}
  </button>
 </>;
}
