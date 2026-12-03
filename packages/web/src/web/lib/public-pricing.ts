import { SERVICE_LABELS, type Area, type Service } from "../../api/lib/pricing";
export { UK_RATES, AREA_LABELS, estimateQuote, type Area, type Service } from "../../api/lib/pricing";
export const SPAIN_RATES={sagunto:{check_in:[75,95,125],check_out:[65,85,110]},pucol:{check_in:[80,100,130],check_out:[70,90,115]},massamagrell:{check_in:[85,105,135],check_out:[75,95,120]}} as const;
export const SPAIN_AREAS={sagunto:"Sagunto / Puerto de Sagunto",pucol:"Puçol",massamagrell:"Massamagrell"} as const;
export type SpainArea=keyof typeof SPAIN_RATES;
export function estimateSpainQuote(q:{area:SpainArea;bedrooms:number;service:Service}):number|null{
 if(!Number.isInteger(q.bedrooms)||q.bedrooms<0||q.bedrooms>=6||q.service==="inventory_only")return null;
 return q.service==="mid_term"?30:SPAIN_RATES[q.area][q.service][q.bedrooms<=2?0:q.bedrooms<=4?1:2];
}
export type QuoteSelection={area:Area;bedrooms:number;service:Service;country?:"GB"|"ES";spainArea?:SpainArea};
export type BookingQuote=Pick<QuoteSelection,"service"|"bedrooms"|"country">;
export const bookingServices=SERVICE_LABELS;
export function bookingHref(q:QuoteSelection){return "/prices?book=1&quoteService="+encodeURIComponent(q.service)+"&quoteBeds="+q.bedrooms+"&quoteCountry="+(q.country??"GB");}
export const SERVICE_ES:Record<Service,string>={check_in:"Inventario de entrada",inventory_only:"Inventario sin entrega de llaves",check_out:"Inventario de salida",mid_term:"Inspección periódica"};
