import {useEffect,useId,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {orpc} from "../lib/api";
import {ukPostcode,type UkAddress} from "../../api/lib/uk-postcode";
import {Button} from "./ui/button";
import {Field,Input,Select} from "./ui/field";

type Props={value:string;onChange:(postcode:string)=>void;onSaved?:(address:UkAddress)=>void;required?:boolean};
export function UkPostcodePicker({value,onChange,onSaved,required=false}:Props){
 const id=useId(),listId=useId(),code=ukPostcode(value);
 const [debounced,setDebounced]=useState<string|null>(null);
 useEffect(()=>{
  if(!code){setDebounced(null);return;}
  const timer=setTimeout(()=>setDebounced(code),350);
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
 return <div className="grid min-w-0 gap-2">
  <Field label="Postcode" htmlFor={id}>
   <Input id={id} value={value} autoComplete="postal-code" autoCapitalize="characters" className="uppercase" maxLength={12} required={required}
    placeholder="e.g. SW1A 2AA" onChange={e=>{onChange(e.target.value.toUpperCase());}} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault();}}/>
  </Field>
  <p className="text-xs text-ink-500">Enter the full postcode. Add the address yourself if it is not already saved.</p>
  {checking&&<p role="status" className="text-xs text-ink-500">Checking postcode…</p>}
  {result&&<p role="status" className="text-xs text-ink-600">{result==="recognised"?"Postcode verified.":result==="not_found"?"Postcode not found in the latest list. Check for a typo or continue.":result==="format_only"?"Northern Ireland postcode format is valid. Check the full address yourself.":"Postcode check unavailable. You can still continue."}</p>}
  {result==="unavailable"&&!checking&&<Button type="button" size="sm" variant="outline" className="w-fit" onClick={()=>void check.refetch()}>Retry postcode check</Button>}
  {onSaved&&code&&(!search||q.isFetching)&&!choices.length&&<p role="status" className="text-xs text-ink-500">Looking for saved properties…</p>}
  {choices.length>0&&<Field label="Choose a saved property" htmlFor={listId}><Select id={listId} value="" onChange={e=>{
   const row=choices.find(item=>item.id===e.target.value);if(row)onSaved?.(row);
  }}>
   <option value="">Select an address</option>{choices.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}
  </Select></Field>}
  {search&&!q.isFetching&&!choices.length&&<p role="status" className="text-xs text-ink-500">{q.isError?"Saved properties couldn’t be checked. You can still enter the address.":"No saved property matches this postcode."}</p>}
 </div>;
}
