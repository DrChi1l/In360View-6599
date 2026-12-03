/** Agreed UK retail rates, in GBP, shared by quotes and invoice suggestions. */
export const UK_RATES={
 ealing:{check_in:[125,190],inventory_only:[115,180],check_out:[100,170]},
 bucks:{check_in:[90,140],inventory_only:[85,130],check_out:[80,125]},
 berks:{check_in:[110,160],inventory_only:[105,150],check_out:[100,140]},
} as const;
export type Area=keyof typeof UK_RATES;
export type Service=keyof typeof UK_RATES.ealing|"mid_term";
export const AREA_LABELS:Record<Area,string>={ealing:"Ealing Borough",bucks:"Buckinghamshire",berks:"Berkshire"};
export const SERVICE_LABELS:Record<Service,string>={check_in:"Check-In Inventory",inventory_only:"Inventory Only",check_out:"Check-Out Inventory",mid_term:"Mid-Term Inspection"};
export function estimateQuote(q:{area:Area;bedrooms:number;service:Service}):number|null{
 if(!Number.isInteger(q.bedrooms)||q.bedrooms<0||q.bedrooms>=6)return null;
 return q.service==="mid_term"?50:UK_RATES[q.area][q.service][q.bedrooms===5?1:0];
}
/** Town names are suggestions, not a statutory borough boundary lookup. Ambiguous or unknown areas need manual confirmation. */
export function suggestArea(p:{city?:string|null;addressLine1?:string|null;addressLine2?:string|null;postcode?:string|null}):Area|null{
 const city=[p.city,p.addressLine2].filter(Boolean).join(", ").toLowerCase();
 if(/\b(ealing|greenford|northolt|southall|hanwell|perivale|acton)\b/.test(city))return "ealing";
 if(/\b(high wycombe|buckinghamshire|beaconsfield|amersham|chesham|marlow|gerrards cross|princes risborough|aylesbury|burnham|bourne end|little chalfont|chinnor|wooburn)\b/.test(city))return "bucks";
 if(/\b(berkshire|slough|reading|maidenhead|windsor|bracknell|wokingham|newbury|thatcham|ascot|crowthorne|sandhurst|datchet|langley|colnbrook)\b/.test(city))return "berks";
 const postcode=(p.postcode??"").trim().toUpperCase().replace(/\s/g,"");
 const district=postcode.match(/^([A-Z]{1,2}\d[A-Z\d]?)\d[A-Z]{2}$/)?.[1]??(p.postcode??"").trim().toUpperCase().split(/\s+/)[0];
 if(["W5","W7","W13","UB2","UB5","UB6"].includes(district))return "ealing";
 if(["HP5","HP6","HP7","HP8","HP9","HP10","HP11","HP12","HP13","HP14","HP15","HP16","HP17","HP18","HP19","HP20","HP21","HP22","HP27","SL8","SL9"].includes(district))return "bucks";
 if(["SL1","SL2","SL3","SL4","SL5","SL6","RG1","RG2","RG4","RG5","RG6","RG12","RG14","RG19","RG40","RG41","RG42","RG45"].includes(district))return "berks";
 return null;
}
export function suggestedJobRate(p:Parameters<typeof suggestArea>[0]&{bedrooms:number},type:string,override?:Area|null){const area=override??suggestArea(p);const service=Object.hasOwn(SERVICE_LABELS,type)?type as Service:null;return {area,rate:area&&service?estimateQuote({area,bedrooms:p.bedrooms,service}):null};}
