import { useState } from "react";
import { ArrowRight, Calculator } from "lucide-react";
import { Link } from "wouter";
import { useLang } from "../lib/i18n";
import { estimateQuote,estimateSpainQuote,bookingHref,SPAIN_AREAS,SERVICE_ES,type Area,type SpainArea,type Service,type QuoteSelection } from "../lib/public-pricing";
import { Button } from "./ui/button";
export function PublicQuote({onBook,country:initialCountry,initialArea="ealing",initialSpainArea="sagunto"}:{onBook?:(q:QuoteSelection)=>void;country?:"GB"|"ES";initialArea?:Area;initialSpainArea?:SpainArea}) {
 const {lang}=useLang(),es=lang==="es";
 const [country,setCountry]=useState<"GB"|"ES">(initialCountry??"GB");
 const [area,setArea]=useState<Area>(initialArea),[spainArea,setSpainArea]=useState<SpainArea>(initialSpainArea),[bedrooms,setBedrooms]=useState(2),[service,setService]=useState<Service>("check_in");
 const q:QuoteSelection={area,bedrooms,service,country,spainArea};const price=country==="GB"?estimateQuote(q):estimateSpainQuote({area:spainArea,bedrooms,service});
 const field="w-full min-h-12 rounded-xl border border-ink-200 bg-white px-3 text-sm text-ink-900";
 return <section id="quote" className="rounded-[26px] border border-ink-100 bg-white p-5 shadow-soft sm:p-8">
 <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-brand-100 text-brand-800"><Calculator className="size-5"/></span><div><h2 className="text-xl font-semibold text-ink-900">{es?"Calcule su presupuesto":"Get an instant estimate"}</h2><p className="text-xs text-ink-500">{es?"Seleccione el país, la zona, el tamaño de la vivienda y el servicio.":"Choose the property's country, area, size and service."}</p></div></div>
 <div className="mt-5 flex gap-2" role="group" aria-label={es?"País del inmueble":"Property country"}>{(["GB","ES"] as const).map(code=><button key={code} type="button" aria-pressed={country===code} onClick={()=>setCountry(code)} className={"flex-1 rounded-lg border px-4 py-3 text-sm font-semibold "+(country===code?"border-brand-800 bg-brand-800 text-white":"border-ink-200 text-brand-800")}>{code==="GB"?(es?"Reino Unido":"United Kingdom"):(es?"España":"Spain")}</button>)}</div>
 <div className="mt-6 grid gap-4 sm:grid-cols-3">
 <label className="grid gap-1.5 text-sm font-medium">{es?"Zona":"Location"}{country==="GB"?<select className={field} value={area} onChange={e=>setArea(e.target.value as Area)}><option value="ealing">{es?"Ealing":"Ealing"}</option><option value="bucks">Buckinghamshire</option><option value="berks">Berkshire</option></select>:<select className={field} value={spainArea} onChange={e=>setSpainArea(e.target.value as SpainArea)}>{Object.entries(SPAIN_AREAS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>}</label>
 <label className="grid gap-1.5 text-sm font-medium">{es?"Dormitorios":"Bedrooms"}<select className={field} value={bedrooms} onChange={e=>setBedrooms(Number(e.target.value))}>{[0,1,2,3,4,5,6].map(n=><option key={n} value={n}>{n===0?(es?"Estudio":"Studio"):n===6?"6+":n}</option>)}</select></label>
 <label className="grid gap-1.5 text-sm font-medium">{es?"Servicio":"Service"}<select className={field} value={service} onChange={e=>setService(e.target.value as Service)}>{(["inventory_only","check_in","check_out","mid_term"] as const).map(k=><option key={k} value={k}>{es?SERVICE_ES[k]:({inventory_only:"Inventory Only",check_in:"Check-in inventory",check_out:"Check-out inventory",mid_term:"Mid-term inspection"})[k]}</option>)}</select></label>
 </div>
 <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-brand-50 p-5 sm:flex-row sm:items-center sm:justify-between">
 <div aria-live="polite"><p className="text-xs font-medium uppercase tracking-wider text-brand-800">{es?"Precio orientativo":"Estimated price"}</p><p className="mt-1 text-3xl font-semibold text-brand-900">{price===null?(es?"Consultar":"On enquiry"):country==="GB"?"£"+price:price+" €"}</p><p className="mt-1 text-xs text-ink-500">{es?"Sujeto a confirmación. Consulte nuestros paquetes de servicios.":"Subject to confirmation. Package rates on enquiry."}</p></div>
 {onBook?<Button className="h-12" onClick={()=>onBook(q)}>{es?"Solicitar reserva":"Request booking"}<ArrowRight className="size-4"/></Button>:<Link href={bookingHref(q)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-5 font-semibold text-white">{es?"Solicitar reserva":"Request booking"}<ArrowRight className="size-4"/></Link>}
 </div><p className="mt-3 text-xs leading-relaxed text-ink-500">{es?"Tarifas para las zonas indicadas. Para viviendas de seis o más dormitorios, servicios especiales u otras localidades, solicite un presupuesto personalizado.":"Rates apply to the listed areas. Six or more bedrooms, other locations and special services are quoted separately."}</p>
 </section>;
}
