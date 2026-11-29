import { useState } from "react";
import { useQuery,useMutation,useQueryClient } from "@tanstack/react-query";
import { Button } from "./ui/button";
import { Card,Input,Textarea } from "./ui/field";
import { ErrorNote } from "./empty-state";
import { orpc } from "../lib/api";
export function TenantShare({reportId,completed,email:initialEmail}:{reportId:string;completed:boolean;email?:string|null}){
 const cache=useQueryClient();
 const review=useQuery(orpc.tenantReport.staffReview.queryOptions({input:{reportId},refetchInterval:30000}));
 const [email,setEmail]=useState(initialEmail??"");
 const [notes,setNotes]=useState<Record<string,string>>({});
 const [copied,setCopied]=useState(false);
 const refresh=()=>{void cache.invalidateQueries({queryKey:orpc.tenantReport.key()});};
 const send=useMutation(orpc.tenantReport.publish.mutationOptions({onSuccess:refresh}));
 const decide=useMutation(orpc.tenantReport.decide.mutationOptions({onSuccess:refresh}));
 const pdf=useMutation(orpc.tenantReport.reviewedPdf.mutationOptions({onSuccess:r=>window.location.assign(r.url)}));
 const r=review.data;
 return <Card className="space-y-3 p-4"><h2 className="font-semibold">Tenant review & approval</h2>
 <p className="text-xs text-ink-500">Share the completed inspection. The original record is preserved.</p>
 <p className="text-sm font-medium">{r?.status==="submitted"?"Signed response received":r?.status==="open"?"Awaiting tenant submission":"Not yet shared"}</p>
 {r?.status!=="submitted"&&<><Input aria-label="Tenant email" type="email" placeholder="Tenant email (optional)" value={email} onChange={e=>setEmail(e.target.value)}/><Button disabled={!completed||send.isPending||review.isLoading} onClick={()=>send.mutate({reportId,email:email.trim()||undefined,origin:window.location.origin})}>{send.isPending?"Preparing…":r?.status==="open"?"Renew / resend link":"Send to tenant"}</Button>
 {send.data&&<><p className="text-xs">{send.data.emailed?"Email accepted for delivery.":send.data.emailError??"Private link created."}</p><Input readOnly value={send.data.url}/><Button variant="outline" size="sm" onClick={async()=>{try{await navigator.clipboard.writeText(send.data!.url);setCopied(true);}catch{setCopied(false);}}}>{copied?"Copied":"Copy private link"}</Button></>}</>}
 {r?.status==="submitted"&&<><p className="text-sm">{r.name} · {r.approval==="approved"?"Approved":r.approval==="with_observations"?"Signed with observations":"Signed response"}</p><p className="text-xs">{new Date(r.submittedAt!).toLocaleString("en-GB")}</p>{r.signatureUrl&&<img alt="Tenant signature" src={r.signatureUrl} className="h-16 object-contain"/>}
 <p className="text-xs">{r.groups.filter(g=>g.history.length).length} of {r.groups.length} feedback groups reviewed</p>
 {r.groups.map(g=><div key={g.key} className="space-y-2 rounded-lg border border-ink-200 p-3"><h3 className="font-semibold text-sm">{g.label}</h3>{g.comments.map((c,i)=><p key={i} className="whitespace-pre-wrap text-sm">{c}</p>)}{g.photos.map(p=><figure key={p.assetId}>{p.url?<a href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt={p.caption||"Tenant evidence"} className="max-h-44 w-full object-contain"/></a>:<p>Photo unavailable</p>}<figcaption className="text-xs">{p.caption}</figcaption></figure>)}
 {g.history.map((d,i)=><p key={i} className="text-xs whitespace-pre-wrap"><strong>{d.decision==="accepted"?"Accepted":"Not accepted"}</strong> — {d.reviewer}, {new Date(d.at).toLocaleString("en-GB")}<br/>{d.comment}</p>)}
 <Textarea aria-label="Review comment" placeholder="Your response / reason" value={notes[g.key]??""} maxLength={5000} onChange={e=>setNotes(n=>({...n,[g.key]:e.target.value}))}/>
 <div className="flex flex-wrap gap-2">{(["accepted","not_accepted"] as const).map(decision=><Button key={decision} size="sm" variant="outline" disabled={decide.isPending||(decision==="not_accepted"&&!notes[g.key]?.trim())} onClick={()=>decide.mutate({reportId,shareId:r.shareId,key:g.key,decision,comment:notes[g.key]??""})}>{decision==="accepted"?"Accept":"Do not accept"}</Button>)}</div></div>)}
 <Button disabled={pdf.isPending||r.groups.some(g=>!g.history.length)} onClick={()=>pdf.mutate({reportId})}>{pdf.isPending?"Generating…":"Download reviewed report"}</Button><p className="text-xs text-ink-500">All observations, including rejected ones, and decision history appear in the separate review appendix.</p></>}
 <ErrorNote error={review.error??send.error??decide.error??pdf.error}/></Card>
}
