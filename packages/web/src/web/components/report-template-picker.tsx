import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { reportTemplateTypeSchema } from "../../shared/report-template";
import { client, orpc } from "../lib/api";
import { Card, SectionTitle, Select } from "./ui/field";
import { Button } from "./ui/button";

export function ReportTemplatePicker({id,type}:{id:string;type:string}){
  const [choice,setChoice]=useState("");
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState("");
  const [failed,setFailed]=useState(false);
  const qc=useQueryClient();
  const validated=reportTemplateTypeSchema.safeParse(type);
  const list=useQuery(orpc.reportTemplates.list.queryOptions({input:{reportType:validated.data},enabled:validated.success,retry:false}));
  const applied=useQuery(orpc.reportTemplates.applied.queryOptions({input:{reportId:id},enabled:list.isSuccess,retry:false}));
  if(!list.isSuccess||!applied.isSuccess)return null;
  async function apply(templateId:string|null){
    setPending(true);setFailed(false);setMessage("");
    try{
      await client.reportTemplates.apply({reportId:id,templateId});
      await Promise.all([applied.refetch(),qc.invalidateQueries({queryKey:orpc.documents.key()}),qc.invalidateQueries({queryKey:orpc.reports.key()})]);
      setMessage("Layout saved. Generate a fresh PDF to see it.");
    }catch(error){setFailed(true);setMessage(error instanceof Error?error.message:"Could not save the layout.");}
    finally{setPending(false);}
  }
  return <Card className="space-y-2 p-4">
    <SectionTitle>PDF template</SectionTitle>
    <p className="text-xs text-ink-700">{applied.data?<>Applied: <strong>{applied.data.name}</strong> (version {applied.data.version})</>:"Using the standard In360View layout."} <Link href="/account/report-templates" className="underline">Manage templates</Link></p>
    {!!list.data?.length&&<div className="flex flex-wrap gap-2">
      <Select aria-label="Choose a saved template" disabled={pending} value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Choose a saved template</option>{list.data.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</Select>
      <Button disabled={!choice||pending} onClick={()=>void apply(choice)}>Apply to draft</Button>
    </div>}
    {applied.data&&<button type="button" disabled={pending} className="text-xs underline" onClick={()=>void apply(null)}>Use standard layout</button>}
    {message&&<p role={failed?"alert":"status"} className="text-xs">{message}</p>}
  </Card>;
}
