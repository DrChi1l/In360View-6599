import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {orpc} from "@/lib/api";
import {Field} from "@/components/editor-ui";
import {Action,Line,Panel,QueryState,Section} from "@/components/mobile-ui";
import {filterRecipients,type Recipient} from "@/lib/client-delivery";
export function ClientDirectory({selected,onSelect}:{selected?:string;onSelect?:(client:Recipient)=>void}){
 const [search,setSearch]=useState("");
 const q=useQuery(orpc.documents.clients.queryOptions({staleTime:0}));
 const rows=filterRecipients(q.data??[],search);
 return <><Field label="Search clients by name, company or email" value={search} onChange={setSearch}/><QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>{["agency","landlord"].map(role=><SectionGroup key={role} role={role} rows={rows.filter(c=>c.role===role)} selected={selected} onSelect={onSelect}/>)}</>;
}
function SectionGroup({role,rows,selected,onSelect}:{role:string;rows:Recipient[];selected?:string;onSelect?:(client:Recipient)=>void}){
 return <><Section title={role==="agency"?"Estate agencies":"Landlords"}/>{rows.length===0&&<Line muted>No matching registered accounts.</Line>}{rows.map(c=><Panel key={c.id}><Line>{c.companyName||c.name}</Line>{!!c.companyName&&<Line muted>{c.name}</Line>}<Line muted>{c.email}</Line>{onSelect&&<Action kind={selected===c.id?"primary":"secondary"} label={selected===c.id?"Selected":"Select client"} onPress={()=>onSelect(c)}/>}</Panel>)}</>;
}
