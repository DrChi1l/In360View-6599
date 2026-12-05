import { useState } from "react";
import { UK_RATES, AREA_LABELS, SPAIN_AREAS, SPAIN_RATES, SERVICE_ES, type Service } from "../lib/public-pricing";
import { PublicQuote } from "../components/public-quote";
import { usePublicSeo } from "../lib/public-seo";
import { GuruChat } from "../components/guru-chat";
import { Link } from "wouter";
import { ArrowLeft, CalendarClock, Download } from "lucide-react";
import { Button } from "../components/ui/button";
import { BookingDialog, useBookingDialog } from "../components/booking-dialog";
import { PublicHeader } from "../components/public-header";
import { useLang } from "../lib/i18n";
const LABELS:Record<Service,string>={check_in:"Check-in inventory",inventory_only:"Inventory Only",check_out:"Check-out inventory",mid_term:"Mid-term inspection"};
export default function Prices() {
 const {lang}=useLang(),es=lang==="es";
 const [country,C]=useState<"GB"|"ES">("GB");
 const booking=useBookingDialog();
 const title=es?"Tarifas de inventarios e inspecciones":"Inventory and inspection prices";
 const intro=es?"Somos una empresa con sede en el Reino Unido y prestamos servicios en el Reino Unido y España. Consulte las tarifas de cada país en su moneda correspondiente.":"We are based in the United Kingdom and provide services in the UK and Spain. View the local rates and currency for each country.";
 usePublicSeo(title,intro,"/prices");
 const rows=country==="GB"?(Object.keys(UK_RATES) as (keyof typeof UK_RATES)[]).map(a=>({label:es&&a==="ealing"?"Ealing":AREA_LABELS[a],rates:UK_RATES[a]})):(Object.keys(SPAIN_RATES) as (keyof typeof SPAIN_RATES)[]).map(a=>({label:SPAIN_AREAS[a],rates:{...SPAIN_RATES[a],inventory_only:[null,null,null]}}));
 const beds=country==="GB"?(es?["Hasta 4 dormitorios","5 dormitorios"]:["Up to 4 bedrooms","5 bedrooms"]):(es?["Hasta 2","3–4","5"]:["Up to 2","3–4","5"]);
 const format=(v:number|null)=>v===null?(es?"Consultar":"On enquiry"):country==="GB"?"£"+v:v+" €";
 return <div className="min-h-screen bg-white"><BookingDialog open={booking.open} onClose={booking.hide} quote={booking.quote}/>{!booking.open&&<GuruChat onBook={booking.show}/>}<PublicHeader onBook={booking.show}/>
 <main className="mx-auto max-w-5xl px-5 py-10 sm:py-14"><Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-500"><ArrowLeft className="size-4"/>{es?"Volver al inicio":"Back to home"}</Link><h1 className="text-4xl font-bold text-ink-900">{title}</h1><p className="mt-3 max-w-2xl text-ink-700">{intro}</p>
 <div className="mt-8 flex gap-3" role="group" aria-label={es?"País de prestación del servicio":"Service country"}>{(["GB","ES"] as const).map(code=><button key={code} type="button" onClick={()=>C(code)} aria-pressed={country===code} className={"flex-1 rounded-xl border px-4 py-4 text-sm font-semibold "+(country===code?"bg-brand-800 border-brand-800 text-white":"border-ink-200 text-brand-800")}>{code==="GB"?(es?"Reino Unido · GBP":"United Kingdom · GBP"):(es?"España · EUR":"Spain · EUR")}</button>)}</div>
 <div className="mt-6"><PublicQuote key={country} country={country} onBook={booking.showQuote}/></div>
 <div className="mt-8 grid gap-4">{rows.map(row=><section key={row.label} className="overflow-hidden rounded-xl border border-ink-200"><h2 className="bg-brand-800 px-5 py-3 text-lg font-semibold text-white">{row.label}</h2><table className="w-full text-sm"><thead><tr className="bg-brand-50"><th className="p-3 text-left">{es?"Servicio":"Service"}</th>{beds.map(v=><th key={v} className="p-3 text-right">{v}</th>)}</tr></thead><tbody>{(["check_in","inventory_only","check_out"] as const).map(k=><tr key={k} className="border-t border-ink-100"><td className="p-3">{es?SERVICE_ES[k]:LABELS[k]}</td>{row.rates[k].map((v,i)=><td key={i} className="p-3 text-right font-semibold">{format(v)}</td>)}</tr>)}</tbody></table></section>)}</div>
 <p className="mt-4 text-sm text-ink-700">{country==="GB"?(es?"Inspección periódica: 50 £. Paquetes desde 25 £, según la zona y el servicio contratado.":"Mid-term inspection: £50. Packages from £25, depending on location and booking."):(es?"Inspección periódica: 30 € por visita. Consulte los paquetes de servicios y las tarifas de planos.":"Mid-term inspection: €30 per visit. Packages and floorplans on enquiry.")} {es?"Viviendas de seis o más dormitorios y servicios especiales: presupuesto personalizado.":"Six or more bedrooms and special requirements: quote on request."}</p>
 {country==="GB"&&<div className="mt-6 flex flex-wrap gap-3"><a href="/in360view-price-list.pdf" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-800 px-5 py-3 text-sm font-semibold text-white"><Download className="size-4"/>{es?"Abrir PDF del Reino Unido (en inglés)":"Open UK price list PDF"}</a><a href="/in360view-price-list.pdf" download="In360View-UK-Price-List.pdf" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-ink-200 px-5 py-3 text-sm font-semibold text-brand-800"><Download className="size-4"/>{es?"Descargar PDF":"Download PDF"}</a></div>}
 <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-100 p-6"><div><h2 className="font-semibold">{es?"¿Desea reservar una visita?":"Ready to book?"}</h2><p className="text-sm text-ink-700">{es?"Solicite una fecha y le confirmaremos la visita por correo electrónico.":"Choose a date and we will confirm the visit by email."}</p></div><Button onClick={()=>booking.showQuote({area:"ealing",country,bedrooms:2,service:"check_in"})}><CalendarClock className="size-4"/>{es?"Solicitar reserva":"Request booking"}</Button></div></main><footer className="border-t border-ink-100 py-8"><p className="mx-auto max-w-6xl px-5 text-sm text-ink-500">In360View · {es?"Sede en el Reino Unido · Servicios en el Reino Unido y España":"Based in the UK · Serving the UK and Spain"} · <Link href="/terms" className="text-brand-800">{es?"Condiciones de reserva":"Booking terms"}</Link> · <Link href="/privacy" className="text-brand-800">{es?"Aviso de privacidad":"Privacy notice"}</Link></p></footer></div>;
}
