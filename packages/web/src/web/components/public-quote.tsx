import { PUBLIC_UK_ONLY, publicUkPriceBand } from "../lib/public-market";
import { useState } from "react";
import { ArrowRight, Calculator } from "lucide-react";
import { Link } from "wouter";
import { useLang } from "../lib/i18n";
import { estimateQuote,estimateSpainQuote,bookingHref,SPAIN_AREAS,SERVICE_ES,type Area,type SpainArea,type Service,type QuoteSelection } from "../lib/public-pricing";
import { Button } from "./ui/button";
type QuoteProps={onBook?:(q:QuoteSelection)=>void;country?:"GB"|"ES";initialArea?:Area;initialSpainArea?:SpainArea};
export function PublicQuote(props:QuoteProps){
 return PUBLIC_UK_ONLY?<UkQuote onBook={props.onBook}/>:<InternationalQuote {...props}/>;
}
function InternationalQuote({onBook,country:initialCountry,initialArea="ealing",initialSpainArea="sagunto"}:{onBook?:(q:QuoteSelection)=>void;country?:"GB"|"ES";initialArea?:Area;initialSpainArea?:SpainArea}) {
 const {lang,language}=useLang(),es=lang==="es",ro=language==="ro";
 const [country,setCountry]=useState<"GB"|"ES">(initialCountry??"GB");
 const [area,setArea]=useState<Area>(initialArea),[spainArea,setSpainArea]=useState<SpainArea>(initialSpainArea),[bedrooms,setBedrooms]=useState(2),[service,setService]=useState<Service>("check_in");
 const q:QuoteSelection={area,bedrooms,service,country,spainArea};const price=country==="GB"?estimateQuote(q):estimateSpainQuote({area:spainArea,bedrooms,service});
 const field="w-full min-h-12 rounded-xl border border-ink-200 bg-white px-3 text-sm text-ink-900";
 return <section id="quote" className="rounded-[26px] border border-ink-100 bg-white p-5 shadow-soft sm:p-8">
 <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-brand-100 text-brand-800"><Calculator className="size-5"/></span><div><h2 className="text-xl font-semibold text-ink-900">{ro?"Calculează un tarif orientativ":es?"Calcule su presupuesto":"Get an instant estimate"}</h2><p className="text-xs text-ink-500">{ro?"Alege țara, zona, dimensiunea locuinței și serviciul dorit.":es?"Seleccione el país, la zona, el tamaño de la vivienda y el servicio.":"Choose the property's country, area, size and service."}</p></div></div>
 <div className="mt-5 flex gap-2" role="group" aria-label={ro?"Țara proprietății":es?"País del inmueble":"Property country"}>{(["GB","ES"] as const).map(code=><button key={code} type="button" aria-pressed={country===code} onClick={()=>setCountry(code)} className={"flex-1 rounded-lg border px-4 py-3 text-sm font-semibold "+(country===code?"border-brand-800 bg-brand-800 text-white":"border-ink-200 text-brand-800")}>{code==="GB"?(ro?"Regatul Unit":es?"Reino Unido":"United Kingdom"):(ro?"Spania":es?"España":"Spain")}</button>)}</div>
 <Link href="/areas/cluj" className="mt-3 inline-block text-sm font-semibold text-brand-800">{ro?"România · județul Cluj — solicită o ofertă":es?"Rumanía · Cluj — solicitar presupuesto":"Romania · Cluj County — request a quote"}</Link><div className="mt-6 grid gap-4 sm:grid-cols-3">
 <label className="grid gap-1.5 text-sm font-medium">{ro?"Zonă":es?"Zona":"Location"}{country==="GB"?<select className={field} value={area} onChange={e=>setArea(e.target.value as Area)}><option value="ealing">{es?"Ealing":"Ealing"}</option><option value="bucks">Buckinghamshire</option><option value="berks">Berkshire</option></select>:<select className={field} value={spainArea} onChange={e=>setSpainArea(e.target.value as SpainArea)}>{Object.entries(SPAIN_AREAS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>}</label>
 <label className="grid gap-1.5 text-sm font-medium">{ro?"Dormitoare":es?"Dormitorios":"Bedrooms"}<select className={field} value={bedrooms} onChange={e=>setBedrooms(Number(e.target.value))}>{[0,1,2,3,4,5,6].map(n=><option key={n} value={n}>{n===0?(ro?"Garsonieră":es?"Estudio":"Studio"):n===6?"6+":n}</option>)}</select></label>
 <label className="grid gap-1.5 text-sm font-medium">{ro?"Serviciu":es?"Servicio":"Service"}<select className={field} value={service} onChange={e=>setService(e.target.value as Service)}>{(["inventory_only","check_in","check_out","mid_term"] as const).map(k=><option key={k} value={k}>{ro?({inventory_only:"Inventariere independentă",check_in:"Inventariere la predare",check_out:"Raport la restituire",mid_term:"Inspecție periodică"})[k]:es?SERVICE_ES[k]:({inventory_only:"Inventory Only",check_in:"Check-in inventory",check_out:"Check-out inventory",mid_term:"Mid-term inspection"})[k]}</option>)}</select></label>
 </div>
 <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-brand-50 p-5 sm:flex-row sm:items-center sm:justify-between">
 <div aria-live="polite"><p className="text-xs font-medium uppercase tracking-wider text-brand-800">{ro?"Tarif estimativ":es?"Precio orientativo":"Estimated price"}</p><p className="mt-1 text-3xl font-semibold text-brand-900">{price===null?(ro?"La cerere":es?"Consultar":"On enquiry"):country==="GB"?"£"+price:price+" €"}</p><p className="mt-1 text-xs text-ink-500">{ro?"Tariful se confirmă la programare. Pachete disponibile la cerere.":es?"Sujeto a confirmación. Consulte nuestros paquetes de servicios.":"Subject to confirmation. Package rates on enquiry."}</p></div>
 {onBook?<Button className="h-12" onClick={()=>onBook(q)}>{ro?"Trimite o solicitare":es?"Consultar disponibilidad":"Make an enquiry"}<ArrowRight className="size-4"/></Button>:<Link href={bookingHref(q)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-5 font-semibold text-white">{ro?"Trimite o solicitare":es?"Consultar disponibilidad":"Make an enquiry"}<ArrowRight className="size-4"/></Link>}
 </div><p className="mt-3 text-xs leading-relaxed text-ink-500">{ro?"Tarifele se aplică zonelor indicate. Pentru locuințe cu șase sau mai multe dormitoare, alte localități sau servicii speciale, solicită o ofertă.":es?"Tarifas para las zonas indicadas. Para viviendas de seis o más dormitorios, servicios especiales u otras localidades, solicite un presupuesto personalizado.":"Rates apply to the listed areas. Six or more bedrooms, other locations and special services are quoted separately."}</p>
 </section>;
}


function UkQuote({onBook}:Pick<QuoteProps,"onBook">){
 const [bedrooms,setBedrooms]=useState(2),[service,setService]=useState<Service>("check_in");
 const q:QuoteSelection={bedrooms,service,area:"ealing",country:"GB"};
 const field="w-full min-h-12 rounded-xl border border-ink-200 bg-white px-3 text-sm text-ink-900";
 return <section id="quote" className="rounded-[26px] border border-ink-100 bg-white p-5 shadow-soft sm:p-8">
 <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-brand-100 text-brand-800"><Calculator className="size-5"/></span><div><h2 className="text-xl font-semibold text-ink-900">Get a price guide</h2><p className="text-sm text-ink-600">Choose a service and tell us how many bedrooms the property has.</p></div></div>
 <div className="mt-5 grid gap-4 sm:grid-cols-2">
 <label className="grid gap-1.5 text-sm font-medium">Service<select className={field} value={service} onChange={e=>setService(e.target.value as Service)}>{Object.entries({inventory_only:"Inventory Only",check_in:"Check-in inventory",check_out:"Check-out inventory",mid_term:"Mid-term inspection"}).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>
 <label className="grid gap-1.5 text-sm font-medium">Bedrooms<select className={field} value={bedrooms} onChange={e=>setBedrooms(Number(e.target.value))}>{[0,1,2,3,4,5,6].map(n=><option key={n} value={n}>{n===0?"Studio":n===6?"6+":n}</option>)}</select></label>
 </div><div className="mt-6 flex flex-col gap-4 rounded-2xl bg-brand-50 p-5 sm:flex-row sm:items-center sm:justify-between">
 <div aria-live="polite"><p className="text-xs font-medium uppercase tracking-wider text-brand-800">Guide price</p><p className="mt-1 text-3xl font-semibold text-brand-900">{publicUkPriceBand(service,bedrooms)}</p><p className="mt-1 text-sm text-ink-600">We’ll confirm your quote once we have the property address.</p></div>
 {onBook?<Button className="h-12" onClick={()=>onBook(q)}>Make an enquiry<ArrowRight className="size-4"/></Button>:<Link href={bookingHref(q)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-5 font-semibold text-white">Make an enquiry<ArrowRight className="size-4"/></Link>}
 </div></section>;
}
