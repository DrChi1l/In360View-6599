import {createPortal} from "react-dom";
import {reportOrbits} from "../lib/report-loader-mark";

export function ReportExportLoader({label}:{label:string}){
 return createPortal(
  <div className="fixed inset-0 z-[100] grid place-items-center bg-[#10102a]/55 p-5" role="status" aria-live="polite">
   <div className="grid w-full max-w-xs justify-items-center gap-3 rounded-2xl bg-white p-7 text-center text-[#17142c] shadow-2xl">
    <svg viewBox="0 0 104 96" className="h-24 w-26" aria-hidden="true">
     <g className="origin-center motion-safe:animate-[spin_3.2s_linear_infinite]">
      {reportOrbits.map(o=><path key={o.color} d={o.path} stroke={o.color} strokeWidth="3" fill="none" strokeLinecap="round"/>)}
     </g>
     <text x="52" y="55" textAnchor="middle" fill="#12065c" fontSize="20" fontWeight="700">360°</text>
    </svg>
    <p className="font-semibold">{label}</p>
    <p className="text-sm text-[#54536a]">Larger reports can take a little longer.</p>
   </div>
  </div>,document.body,
 );
}
