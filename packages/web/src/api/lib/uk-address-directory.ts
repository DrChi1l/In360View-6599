import { z } from "zod";
import { ukAddressKey, ukPostcode, type UkAddress } from "./uk-postcode";

const address = z.object({
 label:z.string().trim().min(1).max(600),postcode:z.string().max(20),
 uprn:z.number().int().nullable().optional(),
 post_town:z.string().trim().max(120).nullable().optional(),
});
const response = z.object({postcode:z.string().max(20),results:z.array(z.unknown()).max(200),count:z.number().int().nonnegative(),total:z.number().int().nonnegative()});
const collator=new Intl.Collator("en-GB",{numeric:true,sensitivity:"base"});
export function parseDirectoryPage(raw:unknown, postcode:string, offset:number) {
 const data=response.parse(raw);
 if(ukPostcode(data.postcode)!==postcode)throw Error("Unexpected postcode");
 const seen=new Set<string>();
 const directory=data.results.flatMap((raw):UkAddress[]=>{
  const found=address.safeParse(raw);
  if(!found.success||ukPostcode(found.data.postcode)!==postcode)return [];
  const row=found.data;
  // The display label contains flat names and dependent streets even where the
  // provider's individual fields are incomplete. Preserve all its address parts.
  const parts=row.label.split(",").map(s=>s.trim()).filter(Boolean);
  if(parts.length&&ukPostcode(parts[parts.length-1]!)===postcode)parts.pop();
  const city=row.post_town??"";
  if(city&&parts.length>1&&parts[parts.length-1]?.toUpperCase()===city.toUpperCase())parts.pop();
  const addressLine1=parts.shift()??"";
  const addressLine2=parts.join(", ");
  if(!addressLine1||addressLine1.length>200||addressLine2.length>200)return [];
  const key=ukAddressKey({addressLine1,addressLine2,city,postcode});
  if(seen.has(key))return [];
  seen.add(key);
  return [{id:row.uprn!=null?"directory-"+row.uprn:"directory-"+key,label:row.label,addressLine1,addressLine2,city,postcode}];
 }).sort((a,b)=>collator.compare(a.label,b.label));
 return {directory,more:data.count>0&&offset+data.count<data.total};
}

export async function lookupUkDirectory(postcode:string, offset:number) {
 const key=process.env.ADDRESSCONNECT_API_KEY?.trim();
 if(!key)return {available:false,more:false,directory:[] as UkAddress[]};
 try {
  const code=encodeURIComponent(postcode.replace(" ",""));
  const res=await fetch(`https://api.addressconnect.co.uk/v1/postcode/${code}?limit=200&offset=${offset}`,{
   headers:{"X-API-Key":key,Accept:"application/json"},signal:AbortSignal.timeout(2500),redirect:"error",
  });
  if(!res.ok)throw Error("UK address directory unavailable");
  return {available:true,...parseDirectoryPage(await res.json(),postcode,offset)};
 }catch {
  // Do not log a postcode, provider key or response body.
  return {available:false,more:false,directory:[] as UkAddress[]};
 }
}
