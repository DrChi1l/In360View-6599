import {useId, type CSSProperties} from "react";
import {createPortal} from "react-dom";
import {brandOrbits, orbitDigits} from "../lib/report-loader-mark";
import "./report-export-loader.css";

export function ReportExportLoader({label}:{label:string}){
 const id=useId();
 return createPortal(
  <div className="report-export-overlay fixed inset-0 z-[100] grid place-items-center p-6" role="status" aria-live="polite">
   <div className="report-export-card grid w-full max-w-[258px] justify-items-center gap-[5px] rounded-[20px] px-5 pt-3.5 pb-[22px] text-center">
    <svg viewBox="0 0 104 104" className="size-20" aria-hidden="true">
     <defs>{brandOrbits.map(orbit=>{
      const normal=(orbit.tilt+90)*Math.PI/180;
      const dx=orbit.depth*Math.cos(normal),dy=orbit.depth*Math.sin(normal);
      return <linearGradient key={orbit.name} id={id+orbit.name} gradientUnits="userSpaceOnUse"
       x1={52-dx} y1={52-dy} x2={52+dx} y2={52+dy}>
       <stop offset="0" stopColor={orbit.color} stopOpacity={0.48}/>
       <stop offset="1" stopColor={orbit.color}/>
      </linearGradient>;
     })}</defs>
     {brandOrbits.map(orbit=><path key={orbit.name} d={orbit.path} pathLength="100" fill="none"
      stroke={`url(#${id}${orbit.name})`} strokeWidth="2.15" strokeLinecap="round" strokeDasharray="48 52"
      className="report-export-orbit" style={{"--orbit-period":orbit.period+"ms"} as CSSProperties}/>)}
     <path d={orbitDigits} className="report-export-wordmark" transform="translate(52 52) scale(.86) translate(-52 -52)"/>
    </svg>
    <p className="text-base font-semibold leading-[22px]">{label.replace(/(?:…|\.{3})$/,"").trim()}</p>
   </div>
  </div>,document.body,
 );
}
