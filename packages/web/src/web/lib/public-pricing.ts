// UK rates agreed by In360View. Keep the printed price list in sync with this table.
export const UK_RATES = {
  ealing: { check_in: [125,190], check_out:[100,170] },
  bucks: { check_in: [90,140], check_out:[80,125] },
  berks: { check_in: [110,160], check_out:[100,140] },
} as const;
export type Area = keyof typeof UK_RATES;
export type Service = "check_in"|"check_out"|"mid_term";
export type QuoteSelection = {area:Area; bedrooms:number; service:Service};
export function estimateQuote(q:QuoteSelection):number|null {
  if (!Number.isInteger(q.bedrooms)||q.bedrooms<0||q.bedrooms>=6) return null;
  return q.service==="mid_term"?50:UK_RATES[q.area][q.service][q.bedrooms===5?1:0];
}
export const bookingServices:Record<Service,string> = {check_in:"Check-In Inventory",check_out:"Check-Out Inventory",mid_term:"Mid-Term Inspection"};
export function bookingHref(q:QuoteSelection) {
  return "/prices?book=1&quoteService="+encodeURIComponent(q.service)+"&quoteBeds="+q.bedrooms;
}
