import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "../components/app-shell";
import { Card, Input } from "../components/ui/field";
import { ErrorNote, Loading } from "../components/empty-state";
import { useMe } from "../queries/account";
import { orpc } from "../lib/api";

export default function Clients(){
  const me=useMe();
  const [search,setSearch]=useState("");
  const clients=useQuery(orpc.documents.clients.queryOptions({enabled:me.data?.role==="admin"}));
  const rows=(clients.data??[]).filter(c=>[c.name,c.companyName,c.email].some(x=>x?.toLowerCase().includes(search.toLowerCase().trim())));
  return <AppShell title="Clients" subtitle="Designated report recipients" wide>
    {me.isLoading?<Loading/>:me.data?.role!=="admin"?<ErrorNote error="Admin access required."/>:<div className="space-y-4">
    <Input placeholder="Search clients by name or email" value={search} onChange={e=>setSearch(e.target.value)}/>
    <p className="text-sm text-ink-500">Registered agency and landlord accounts. Open a finalised inspection to publish its PDF or email it to a client.</p>
    <ErrorNote error={clients.error}/>{clients.isLoading&&<Loading/>}
    {["agency","landlord"].map(role=><section key={role} className="space-y-2"><h2 className="font-semibold">{role==="agency"?"Estate agencies":"Landlords"}</h2>
      {rows.filter(c=>c.role===role).map(c=><Card className="p-4" key={c.id}><div className="font-semibold">{c.companyName||c.name}</div><div className="text-sm text-ink-500">{c.name} · {c.email}</div></Card>)}
      {!rows.some(c=>c.role===role)&&<Card className="p-4 text-sm text-ink-500">No matching accounts.</Card>}</section>)}
    </div>}
  </AppShell>;
}
