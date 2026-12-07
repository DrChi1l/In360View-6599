import {useEffect,useId,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {orpc} from "../lib/api";
import {ukPostcode,type UkAddress} from "../../api/lib/uk-postcode";
import {Button} from "./ui/button";
import {Field,Input,Select} from "./ui/field";

type Props={value:string;onChange:(postcode:string)=>void;onPick?:(address:UkAddress)=>void;onSaved?:(address:UkAddress)=>void;directory?:boolean;autoLookup?:boolean;required?:boolean};
export function UkPostcodePicker({value,onChange,onPick,onSaved,directory=true,autoLookup=false,required=false}:Props){
 const id=useId(),listId=useId(),code=ukPostcode(value);
 const [active,setActive]=useState(autoLookup),[debounced,setDebounced]=useState<string|null>(null);
 const [page,setPage]=useState(0),[manual,setManual]=useState(false);
 useEffect(()=>{
  if(manual||!active||!code){setDebounced(null);return;}
  const timer=setTimeout(()=>setDebounced(code),400);
  return ()=>clearTimeout(timer);
 },[active,code,manual]);
 const show=!manual&&active&&!!code&&code===debounced;
 const q=useQuery(orpc.addresses.lookupUk.queryOptions({
  input:{postcode:debounced??"",directory,page},enabled:show,retry:false,staleTime:120_000,gcTime:120_000,
  refetchOnWindowFocus:false,refetchOnReconnect:false,
 }));
 const saved=page===0&&onSaved?(q.data?.saved??[]):[];
 const choices=[...saved,...(onPick?(q.data?.directory??[]):[])];
 return <div className="grid min-w-0 gap-2">
  <Field label={directory?"Postcode":"Search saved properties by UK postcode"} htmlFor={id}>
   <Input id={id} value={value} autoComplete="postal-code" autoCapitalize="characters" className="uppercase" maxLength={12} required={required}
    placeholder="e.g. HP11 1AB" onChange={e=>{setPage(0);setActive(true);onChange(e.target.value.toUpperCase());}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();setActive(true);}}}/>
  </Field>
  {directory&&<div className="flex flex-wrap items-start justify-between gap-2">
   <p className="text-xs text-ink-500">{manual?"Address lookup off. Fill in the address below.":"Enter a full UK postcode to choose an address. Online lookup shares only the postcode with the address provider."}</p>
   <button type="button" className="text-xs font-medium underline" onClick={()=>{setManual(!manual);setPage(0);setActive(manual);}}>{manual?"Use address lookup":"Enter address manually"}</button>
  </div>}
  {!manual&&active&&code&&(!show||q.isFetching)&&<p role="status" className="text-xs text-ink-500">Finding addresses…</p>}
  {show&&!q.isFetching&&<>
   {choices.length>0&&<Field label="Choose a house or flat" htmlFor={listId}><Select id={listId} value="" onChange={e=>{
    const result=choices.find(row=>row.id===e.target.value);if(!result)return;
    setActive(false);
    if(result.id.startsWith("directory-"))onPick?.(result);else onSaved?.(result);
   }}>
    <option value="">Select an address</option>
    {saved.length>0&&<optgroup label="Saved properties">{saved.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</optgroup>}
    {!!q.data?.directory.length&&onPick&&<optgroup label="UK address directory">{q.data.directory.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</optgroup>}
   </Select></Field>}
   {(q.isError||(!q.data?.available&&directory))&&<p role="status" className="text-xs text-ink-500">The UK directory isn’t available right now. You can enter the address manually.</p>}
   {!choices.length&&q.data&&(q.data.available||!directory)&&<p role="status" className="text-xs text-ink-500">{directory?"No addresses found. Enter the address manually.":"No saved property matches this postcode."}</p>}
   {(page>0||q.data?.more)&&<div className="flex gap-2">
    {page>0&&<Button type="button" size="sm" variant="outline" onClick={()=>setPage(page-1)}>Previous addresses</Button>}
    {q.data?.more&&page<4&&<Button type="button" size="sm" variant="outline" onClick={()=>setPage(page+1)}>More addresses</Button>}
   </div>}
  </>}
 </div>;
}
