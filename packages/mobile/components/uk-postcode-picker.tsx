import {useEffect,useState} from "react";
import {useMutation,useQuery} from "@tanstack/react-query";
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
 const search=!!onSaved&&!!code&&code===debounced;
 const q=useQuery(orpc.addresses.lookupUk.queryOptions({
  input:{postcode:debounced??""},enabled:search,retry:false,staleTime:0,
  refetchOnWindowFocus:false,refetchOnReconnect:false,
 }));
 const check=useMutation(orpc.addresses.checkUk.mutationOptions({networkMode:"always",retry:false}));
 const checking=!!code&&check.variables?.postcode===code&&check.isPending;
 const result=!!code&&check.variables?.postcode===code?(check.isError?"unavailable":check.data?.status):undefined;
 const choices=search?q.data?.saved??[]:[];
 const rows=choices.filter(row=>row.label.toLowerCase().includes(filter.trim().toLowerCase()));
 return <>
  <Field label="Postcode" value={value} onChange={s=>{check.reset();S(12);F("");onChange(s.toUpperCase().slice(0,12));}}/>
  <Action kind="secondary" label={checking?"Checking…":"Check UK postcode"} disabled={!code||checking} onPress={()=>{if(code)check.mutate({postcode:code});}}/>
  <Line muted>{t("Optional: sends only the postcode to Postcodes.io. Enter the house or flat address yourself.")}</Line>
  {result&&<Line muted>{t(result==="recognised"?"UK postcode recognised. Check the full address before saving.":result==="not_found"?"UK postcode not recognised. Check for a typo or continue if it’s correct.":"Postcode check unavailable. You can still continue.")}</Line>}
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
