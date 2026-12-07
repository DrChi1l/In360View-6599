import {useEffect,useId,useState} from "react";
import {useMutation,useQuery} from "@tanstack/react-query";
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
 const search=!!onSaved&&!!code&&code===debounced;
 const q=useQuery(orpc.addresses.lookupUk.queryOptions({
  input:{postcode:debounced??""},enabled:search,retry:false,staleTime:0,
  refetchOnWindowFocus:false,refetchOnReconnect:false,
 }));
 const check=useMutation(orpc.addresses.checkUk.mutationOptions({networkMode:"always",retry:false}));
 const checking=!!code&&check.variables?.postcode===code&&check.isPending;
 const result=!!code&&check.variables?.postcode===code?(check.isError?"unavailable":check.data?.status):undefined;
 const choices=search?q.data?.saved??[]:[];
 return <div className="grid min-w-0 gap-2">
  <Field label="Postcode" htmlFor={id}>
   <Input id={id} value={value} autoComplete="postal-code" autoCapitalize="characters" className="uppercase" maxLength={12} required={required}
    placeholder="e.g. SW1A 2AA" onChange={e=>{check.reset();onChange(e.target.value.toUpperCase());}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(code&&!checking)check.mutate({postcode:code});}}}/>
  </Field>
  <div className="flex flex-wrap items-center gap-2">
   <Button type="button" size="sm" variant="outline" disabled={!code||checking} onClick={()=>{if(code)check.mutate({postcode:code});}}>{checking?"Checking…":"Check UK postcode"}</Button>
   <p className="text-xs text-ink-500">Optional: sends only the postcode to Postcodes.io. Enter the house or flat address yourself.</p>
  </div>
  {result&&<p role="status" className="text-xs text-ink-600">{result==="recognised"?"UK postcode recognised. Check the full address before saving.":result==="not_found"?"UK postcode not recognised. Check for a typo or continue if it’s correct.":"Postcode check unavailable. You can still continue."}</p>}
  {onSaved&&code&&(!search||q.isFetching)&&!choices.length&&<p role="status" className="text-xs text-ink-500">Looking for saved properties…</p>}
  {choices.length>0&&<Field label="Choose a saved property" htmlFor={listId}><Select id={listId} value="" onChange={e=>{
   const row=choices.find(item=>item.id===e.target.value);if(row)onSaved?.(row);
  }}>
   <option value="">Select an address</option>{choices.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}
  </Select></Field>}
  {search&&!q.isFetching&&!choices.length&&<p role="status" className="text-xs text-ink-500">{q.isError?"Saved properties couldn’t be checked. You can still enter the address.":"No saved property matches this postcode."}</p>}
 </div>;
}
