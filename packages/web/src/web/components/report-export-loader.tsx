import type {CSSProperties} from "react";
import {createPortal} from "react-dom";
import {reportOrbits} from "../lib/report-loader-mark";
import "./report-export-loader.css";

export function ReportExportLoader({label}:{label:string}){
 return createPortal(
  <div className="report-export-overlay fixed inset-0 z-[100] grid place-items-center p-5" role="status" aria-live="polite">
   <div className="report-export-card grid w-full max-w-xs justify-items-center gap-3 rounded-2xl p-7 text-center shadow-2xl">
    <div className="report-export-globe relative h-[104px] w-[104px]" aria-hidden="true">
     {reportOrbits.map(o=><svg key={o.color} viewBox="0 0 104 104" className="report-export-orbit absolute inset-0 h-full w-full"
      style={{"--orbit-azimuth":o.azimuth+"deg","--orbit-phase":o.phase+"deg","--orbit-end":(o.phase+o.direction*360)+"deg","--orbit-period":o.duration+"ms"} as CSSProperties}>
      <circle cx="52" cy="52" r="39" fill="none" stroke={o.color} strokeWidth="2.5" opacity=".28"/>
      <circle cx="52" cy="52" r="39" fill="none" stroke={o.color} strokeWidth="3.5" strokeDasharray="181 64.1" strokeLinecap="round" transform="rotate(-74 52 52)"/>
     </svg>)}
     <div className="report-export-wordmark absolute inset-0 grid place-items-center text-xl font-bold">360°</div>
    </div>
    <p className="font-semibold">{label}</p>
    <p className="report-export-note text-sm">Larger reports can take a little longer.</p>
   </div>
  </div>,document.body,
 );
}
