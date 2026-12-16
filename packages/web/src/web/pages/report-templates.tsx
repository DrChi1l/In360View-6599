import { useQuery } from "@tanstack/react-query";
import { AppShell } from "../components/app-shell";
import { ErrorNote, Loading } from "../components/empty-state";
import { client, orpc } from "../lib/api";
import { useMe } from "../queries/account";
import { canManageReportTemplates } from "../../shared/report-template";
import { ReportTemplateStudio } from "./report-template-studio";
import { reportTemplateReferenceLimit } from "../../shared/report-template";

export default function ReportTemplates(){
  const me=useMe();
  const permitted=canManageReportTemplates(me.data?.role);
  const list=useQuery(orpc.reportTemplates.list.queryOptions({input:{},enabled:permitted,retry:false}));
  return <AppShell title="Report templates" back="/account">
    {me.isPending || (permitted&&list.isPending)?<Loading/>:
    !permitted?<p className="text-sm">This feature is available to clerks and workspace owners.</p>:
    list.error?<ErrorNote error={list.error}/>:
    <ReportTemplateStudio templates={list.data??[]} logoUrl={me.data?.logoUrl??undefined}
      onSave={async(draft,id)=>{
        const expectedVersion=(list.data??[]).find(t=>t.id===id)?.version;
        const saved=await client.reportTemplates.save({...draft,id,expectedVersion});await list.refetch();return saved.id;
      }}
      onUpload={async(file,id)=>{
        if(file.size>reportTemplateReferenceLimit)throw new Error("Choose a PDF or DOCX up to 2 MB.");
        const encoded=await new Promise<string>((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(String(reader.result).split(",",2)[1]??"");
          reader.onerror=()=>reject(new Error("Couldn’t read the reference."));
          reader.readAsDataURL(file);
        });
        await client.reportTemplates.upload({id,filename:file.name,base64:encoded});await list.refetch();
      }}
      onDownloadReference={async(id)=>{
        const {url}=await client.reportTemplates.openReference({id});
        const a=document.createElement("a");a.href=url;a.rel="noreferrer";a.click();
      }}
      onPreview={async(draft)=>{
        const {base64}=await client.reportTemplates.preview({...draft,name:draft.name.trim()||"Layout preview"});
        const bytes=Uint8Array.from(atob(base64),v=>v.charCodeAt(0));
        const url=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
        const a=document.createElement("a");a.href=url;a.download="In360View - Template preview.pdf";a.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
      }}
      onArchive={async id=>{await client.reportTemplates.archive({id});await list.refetch();}}
    />}
  </AppShell>;
}
