import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AppShell } from "../components/app-shell";
import { useMe } from "../queries/account";
import { client } from "../lib/api";
import { ErrorNote, Loading } from "../components/empty-state";

const labels:Record<string,string>={clerk:"Inventory clerk",aspiring:"Aspiring clerk",landlord:"Landlord",agent:"Letting agent",other:"Other",ios:"iPhone",android:"Android",both:"Both",web:"Web"};
export default function Founding50Admin(){
 const me=useMe(),[pages,setPages]=useState([0]),after=pages.at(-1)??0;
 const query=useQuery({queryKey:["founding50-admin",me.data?.id,after],queryFn:()=>client.founding50Admin.list({after}),enabled:me.data?.role==="admin",staleTime:0,gcTime:0,retry:false});
 const [notice,setNotice]=useState("");
 const removal=useMutation({mutationFn:client.founding50Admin.remove,onSuccess:async ({removed})=>{setNotice(removed?"Waitlist entry removed. Its signup position has not been reassigned.":"No matching entry was found. Refresh the list before trying again.");await query.refetch();},onError:()=>setNotice("Could not remove the entry. Please try again.")});
 return <AppShell title="Founding 50 waitlist" subtitle="Confirmed signups in order of email confirmation" back="/account">
  {me.isPending||me.data?.role==="admin"&&query.isPending?<Loading/>:me.data?.role!=="admin"?<ErrorNote error={new Error("Administrator access required.")}/>:query.error?<ErrorNote error={query.error}/>:<>
   <p className="mb-4 text-sm text-ink-700">Only confirmed emails appear here. Positions 1 to 50 are Founding 50. Invitations are not sent automatically.</p>
   {!query.data?.rows.length&&<p className="rounded-xl border border-ink-100 p-4 text-sm">No confirmed signups yet.</p>}
   {notice&&<p role="status" className="mb-3 rounded-xl bg-brand-50 p-3 text-sm">{notice}</p>}
   <ul className="grid gap-3">{query.data?.rows.map(row=><li key={row.position} className="rounded-xl border border-ink-100 bg-white p-4">
    <div className="flex flex-wrap items-center gap-2"><strong>#{row.position} · {row.first_name}</strong><span className="rounded-full bg-brand-50 px-2 py-1 text-xs text-brand-800">{row.position<=50?"Founding 50":"Standard"}</span><span className="text-xs text-ink-700">{row.offer_version==="intro-14d-v2"?"14-day introductory offer":"Original terms"}</span></div>
    <p className="break-all text-sm">{row.email}</p>
    <p className="mt-1 text-xs text-ink-700">{labels[row.role]??row.role} · {row.device?labels[row.device]:"No device provided"} · {row.practice_session?"Practice session requested":"No practice session requested"}</p>
    <p className="mt-1 text-xs text-ink-500">{new Date(row.verified_at).toLocaleString("en-GB",{timeZone:"Europe/London"})}</p>
   <button type="button" disabled={removal.isPending} className="mt-3 text-sm font-medium text-red-700 underline" onClick={()=>{
      if(window.confirm(`Remove ${row.email} from the Founding 50 waitlist? Confirm this is an authorised removal. This does not remove an app account.`)){setNotice("");removal.mutate({position:row.position,email:row.email});}
    }}>Remove from waitlist</button>
   </li>)}</ul>
   <div className="mt-4 flex gap-4 text-sm font-semibold text-brand-800">{pages.length>1&&<button onClick={()=>setPages(p=>p.slice(0,-1))}>Previous page</button>}{query.data?.more&&<button onClick={()=>{const last=query.data?.rows.at(-1)?.position;if(last)setPages(p=>[...p,last]);}}>Next page</button>}</div>
  </>}
 </AppShell>;
}
