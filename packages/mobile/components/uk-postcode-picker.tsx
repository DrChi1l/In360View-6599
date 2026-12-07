import {useEffect,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {ukPostcode,type UkAddress} from "../../web/src/api/lib/uk-postcode";
import {orpc} from "@/lib/api";
import {useLanguage} from "@/lib/language";
import {Action,Line,NavRow} from "@/components/mobile-ui";
import {Field} from "@/components/editor-ui";

type Props={value:string;onChange:(postcode:string)=>void;onPick?:(address:UkAddress)=>void;onSaved?:(address:UkAddress)=>void;directory?:boolean;autoLookup?:boolean};
export function UkPostcodePicker({value,onChange,onPick,onSaved,directory=true,autoLookup=false}:Props){
 const {t}=useLanguage(),code=ukPostcode(value);
 const [active,A]=useState(autoLookup),[debounced,D]=useState<string|null>(null);
 const [manual,M]=useState(false);
 const [page,P]=useState(0),[shown,S]=useState(12),[filter,F]=useState("");
 useEffect(()=>{
  if(manual||!active||!code){D(null);return;}
  const timer=setTimeout(()=>D(code),400);
  return ()=>clearTimeout(timer);
 },[active,code,manual]);
 const show=!manual&&active&&!!code&&code===debounced;
 const q=useQuery(orpc.addresses.lookupUk.queryOptions({
  input:{postcode:debounced??"",directory,page},enabled:show,retry:false,staleTime:120_000,gcTime:120_000,
  refetchOnWindowFocus:false,refetchOnReconnect:false,
 }));
 const saved=page===0&&onSaved?(q.data?.saved??[]):[];
 const choices=[...saved,...(onPick?(q.data?.directory??[]):[])];
 const rows=choices.filter(row=>row.label.toLowerCase().includes(filter.trim().toLowerCase()));
 return <>
  <Field label={directory?"Postcode":"Search saved properties by UK postcode"} value={value} onChange={s=>{A(true);P(0);S(12);F("");onChange(s.toUpperCase().slice(0,12));}}/>
  {directory&&<><Line muted>{t(manual?"Address lookup off. Fill in the address below.":"Enter a full UK postcode to choose an address, or fill in the address below.")}</Line>
   {!manual&&<Line muted>{t("Online lookup shares only the postcode with the address provider.")}</Line>}
   <Action kind="quiet" label={manual?"Use address lookup":"Enter address manually"} onPress={()=>{M(!manual);P(0);F("");A(manual);}}/>
  </>}
  {!manual&&active&&code&&(!show||q.isFetching)&&<Line muted>{t("Finding addresses…")}</Line>}
  {show&&!q.isFetching&&<>
   {!!choices.length&&<><Line>{t("Choose a house or flat")}</Line>
    {choices.length>12&&<Field label="Filter by house or flat" clearable value={filter} onChange={s=>{F(s);S(12);}}/>}
    {rows.slice(0,shown).map(row=><NavRow key={row.id} title={row.label} detail={row.id.startsWith("directory-")?undefined:t("Saved property")} icon="location-outline" onPress={()=>{
     A(false);if(row.id.startsWith("directory-"))onPick?.(row);else onSaved?.(row);
    }}/>)}
    {!rows.length&&<Line muted>{t("No addresses match that filter.")}</Line>}
    {rows.length>shown&&<Action kind="secondary" label="Show more matches" onPress={()=>S(n=>n+12)}/>}
   </>}
   {(q.isError||(!q.data?.available&&directory))&&<Line muted>{t("The UK directory isn’t available right now. You can enter the address manually.")}</Line>}
   {!choices.length&&q.data&&(q.data.available||!directory)&&<Line muted>{t(directory?"No addresses found. Enter the address manually.":"No saved property matches this postcode.")}</Line>}
   {page>0&&<Action kind="secondary" label="Previous addresses" onPress={()=>{P(n=>n-1);S(12);F("");}}/>}
   {q.data?.more&&page<4&&<Action kind="secondary" label="More addresses" onPress={()=>{P(n=>n+1);S(12);F("");}}/>}
  </>}
 </>;
}
