import { UK_RATES, estimateQuote, type Area, type Service } from "../../api/lib/pricing";

/** Temporary launch scope. Stored markets, translations and internal prices are unchanged. */
export const PUBLIC_UK_ONLY = true;

export function publicUkPriceBand(service: Service, bedrooms: number): string {
  const prices = (Object.keys(UK_RATES) as Area[]).map(area => estimateQuote({area,bedrooms,service}));
  const values = prices.filter((p): p is number => p !== null);
  if(!values.length) return "On enquiry";
  const low=Math.min(...values), high=Math.max(...values);
  return low===high?"£"+low:"£"+low+"–£"+high;
}
