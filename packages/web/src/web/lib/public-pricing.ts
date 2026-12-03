import { SERVICE_LABELS, type Area, type Service } from "../../api/lib/pricing";
export { UK_RATES, AREA_LABELS, estimateQuote, type Area, type Service } from "../../api/lib/pricing";
export type QuoteSelection={area:Area;bedrooms:number;service:Service};
export const bookingServices=SERVICE_LABELS;
export function bookingHref(q:QuoteSelection){return "/prices?book=1&quoteService="+encodeURIComponent(q.service)+"&quoteBeds="+q.bedrooms;}
