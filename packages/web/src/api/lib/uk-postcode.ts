/** Full UK-format postcodes only. Do not send partial entries to a directory. */
export function ukPostcode(value: string) {
 const p=value.trim().toUpperCase().replace(/\s+/g,"");
 if (/^(?:JE|GY|IM)\d/.test(p)) return null; // Crown Dependencies, not UK
 return /^(?:GIR0AA|[A-Z]{1,2}\d[A-Z\d]?\d[ABD-HJLNP-UW-Z]{2})(?![\s\S])/.test(p)?p.slice(0,-3)+" "+p.slice(-3):null;
}

export type UkAddress = { id:string; label:string; addressLine1:string; addressLine2:string; city:string; postcode:string };
export type UkLookup = { available:boolean; more:boolean; directory:UkAddress[]; saved:UkAddress[] };
export const ukAddressKey=(address:Omit<UkAddress,"id"|"label">)=>[address.addressLine1,address.addressLine2,address.city,address.postcode].join("|").toUpperCase().replace(/[^A-Z0-9|]/g,"");
