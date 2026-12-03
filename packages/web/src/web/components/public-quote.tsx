import { useState } from "react";
import { ArrowRight, Calculator } from "lucide-react";
import { Link } from "wouter";
import { useLang } from "../lib/i18n";
import { estimateQuote,bookingHref,type Area,type Service,type QuoteSelection } from "../lib/public-pricing";
import { Button } from "./ui/button";

export function PublicQuote({onBook}:{onBook?:(q:QuoteSelection)=>void}) {
 const {lang}=useLang(),es=lang==="es";
 const [area,setArea]=useState<Area>("ealing"),[bedrooms,setBedrooms]=useState(2),[service,setService]=useState<Service>("check_in");
 const q={area,bedrooms,service};const price=estimateQuote(q);
 const field="w-full min-h-12 rounded-xl border border-ink-200 bg-white px-3 text-sm text-ink-900";
 return <section id="quote" className="rounded-[26px] border border-ink-100 bg-white p-5 shadow-soft sm:p-8">
 <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-brand-100 text-brand-800"><Calculator className="size-5"/></span><div><h2 className="text-xl font-semibold text-ink-900">{es?"Presupuesto instantáneo (Reino Unido)":"Get an instant UK quote"}</h2><p className="text-xs text-ink-500">{es?"Seleccione la ubicación, tamaño y servicio.":"Select your area, property size and service."}</p></div></div>
 <div className="mt-6 grid gap-4 sm:grid-cols-3">
 <label className="grid gap-1.5 text-sm font-medium">{es?"Ubicación":"Location"}<select className={field} value={area} onChange={e=>setArea(e.target.value as Area)}><option value="ealing">Ealing Borough</option><option value="bucks">Buckinghamshire</option><option value="berks">Berkshire</option></select></label>
 <label className="grid gap-1.5 text-sm font-medium">{es?"Dormitorios":"Bedrooms"}<select className={field} value={bedrooms} onChange={e=>setBedrooms(Number(e.target.value))}>{[0,1,2,3,4,5,6].map(n=><option key={n} value={n}>{n===0?(es?"Estudio":"Studio"):n===6?"6+":n}</option>)}</select></label>
 <label className="grid gap-1.5 text-sm font-medium">{es?"Servicio":"Service"}<select className={field} value={service} onChange={e=>setService(e.target.value as Service)}><option value="inventory_only">{es?"Solo inventario":"Inventory Only"}</option><option value="check_in">{es?"Inventario de entrada":"Check-in inventory"}</option><option value="check_out">{es?"Inventario de salida":"Check-out inventory"}</option><option value="mid_term">{es?"Inspección intermedia":"Mid-term inspection"}</option></select></label>
 </div>
 <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-brand-50 p-5 sm:flex-row sm:items-center sm:justify-between">
 <div aria-live="polite"><p className="text-xs font-medium uppercase tracking-wider text-brand-800">{es?"Precio estimado":"Estimated price"}</p><p className="mt-1 text-3xl font-semibold text-brand-900">{price===null?(es?"Consultar":"On enquiry"):"£"+price}</p><p className="mt-1 text-xs text-ink-500">{es?"Sujeto a confirmación; paquetes bajo consulta.":"Subject to confirmation; package rates on enquiry."}</p></div>
 {onBook?<Button className="h-12" onClick={()=>onBook(q)}>{es?"Solicitar reserva":"Request booking"}<ArrowRight className="size-4"/></Button>:<Link href={bookingHref(q)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-5 font-semibold text-white">{es?"Solicitar reserva":"Request booking"}<ArrowRight className="size-4"/></Link>}
 </div><p className="mt-3 text-xs leading-relaxed text-ink-500">{es?"Tarifas para las zonas indicadas. Las propiedades de seis o más dormitorios y los servicios especiales requieren presupuesto.":"Rates apply to the listed UK areas. Six or more bedrooms and special requirements are quoted separately. Mid-term packages can be discussed with our team."}</p>
 </section>;
}
