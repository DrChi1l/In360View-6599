import {useEffect,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {ukPostcode,type UkAddress} from "../../web/src/api/lib/uk-postcode";
import {orpc} from "@/lib/api";
import {useLanguage} from "@/lib/language";
import {Action,Line,NavRow} from "@/components/mobile-ui";
import {Field} from "@/components/editor-ui";

type Props={value:string;onChange:(postcode:string)=>void;onSaved?:(address:UkAddress)=>void};
export function UkPostcodePicker({value,onChange,onSaved}:Props){
 const {t}=useLanguage(),code=ukPostcode(value);
 const [debounced,D]=useState<string|null>(null),[shown,S]=useState(12),[filter,F]=useState("");
 useEffect(()=>{
  if(!code){D(null);return;}
  const timer=setTimeout(()=>D(code),350);
  return ()=>clearTimeout(timer);
 },[code]);
 const ready=!!code&&code===debounced;
 const search=!!onSaved&&ready;
 const q=useQuery(orpc.addresses.lookupUk.queryOptions({
  input:{postcode:debounced??""},enabled:search,retry:false,staleTime:0,
  refetchOnWindowFocus:false,refetchOnReconnect:false,
 }));
 const check=useQuery(orpc.addresses.checkUk.queryOptions({
  input:{postcode:debounced??""},enabled:ready,retry:false,staleTime:180_000,
  refetchOnWindowFocus:false,refetchOnReconnect:true,
 }));
 const checking=!!code&&(!ready||check.isFetching);
 const result=ready?(check.isError?"unavailable":check.data?.status):undefined;
 const choices=search?q.data?.saved??[]:[];
 const rows=choices.filter(row=>row.label.toLowerCase().includes(filter.trim().toLowerCase()));
 return <>
  <Field label="Postcode" value={value} onChange={s=>{S(12);F("");onChange(s.toUpperCase().slice(0,12));}}/>
  <Line muted>{t("Enter the full postcode. Add the address yourself if it is not already saved.")}</Line>
  {checking&&<Line muted>{t("Checking postcode…")}</Line>}
  {result&&<Line muted>{t(result==="recognised"?"Postcode verified.":result==="not_found"?"Postcode not found in the latest list. Check for a typo or continue.":result==="format_only"?"Northern Ireland postcode format is valid. Check the full address yourself.":"Postcode check unavailable. You can still continue.")}</Line>}
  {result==="unavailable"&&!checking&&<Action kind="quiet" label="Retry postcode check" onPress={()=>void check.refetch()}/>}
  {onSaved&&code&&(!search||q.isFetching)&&!choices.length&&<Line muted>{t("Looking for saved properties…")}</Line>}
  {!!choices.length&&<><Line>{t("Choose a saved property")}</Line>
   {choices.length>12&&<Field label="Filter by house or flat" clearable value={filter} onChange={s=>{F(s);S(12);}}/>}
   {rows.slice(0,shown).map(row=><NavRow key={row.id} title={row.label} detail={t("Saved property")} icon="location-outline" onPress={()=>onSaved?.(row)}/>)}
   {!rows.length&&<Line muted>{t("No addresses match that filter.")}</Line>}
   {rows.length>shown&&<Action kind="secondary" label="Show more matches" onPress={()=>S(n=>n+12)}/>}
  </>}
  {search&&!q.isFetching&&!choices.length&&<Line muted>{t(q.isError?"Saved properties couldn’t be checked. You can still enter the address.":"No saved property matches this postcode.")}</Line>}
 </>;
}
