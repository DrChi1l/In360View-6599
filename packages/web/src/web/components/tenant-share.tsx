import { useEffect,useRef,useState } from "react";
import { useQuery,useMutation,useQueryClient } from "@tanstack/react-query";
import { Button } from "./ui/button";
import { Card,Input,Textarea } from "./ui/field";
import { ReportExportLoader } from "./report-export-loader";
import { TenantReviewDeadline } from "./tenant-review-deadline";
import { ErrorNote } from "./empty-state";
import { orpc } from "../lib/api";
export function TenantShare({reportId,completed,email:initialEmail}:{reportId:string;completed:boolean;email?:string|null}){
 const cache=useQueryClient();
 const review=useQuery(orpc.tenantReport.staffReview.queryOptions({input:{reportId},refetchInterval:30000}));
 const [email,setEmail]=useState(initialEmail??"");
 const [notes,setNotes]=useState<Record<string,string>>({});
 const [copied,setCopied]=useState(false);
 const [recipient,setRecipient]=useState("");
 const [confirmRedraft,setConfirmRedraft]=useState(false);
 const refresh=()=>{void cache.invalidateQueries({queryKey:orpc.tenantReport.key()});};
 const send=useMutation(orpc.tenantReport.publish.mutationOptions({onSuccess:refresh}));
 const decide=useMutation(orpc.tenantReport.decide.mutationOptions({onSuccess:refresh}));
 const pdf=useMutation(orpc.tenantReport.reviewedPdf.mutationOptions({onSuccess:result=>{
   const status=review.data?.status;
   if(status==="deadline_passed"){refresh();void cache.invalidateQueries({queryKey:orpc.reports.key()});}
   window.location.assign(status==="deadline_passed"||(status==="submitted"&&review.data?.finalisedAt)?result.downloadUrl:result.url);
 }}));
 const prepare=useMutation(orpc.tenantReport.reviewedPdf.mutationOptions({onSuccess:()=>{refresh();void cache.invalidateQueries({queryKey:orpc.reports.key()});}}));
 const attempted=useRef<string|null>(null);
 useEffect(()=>{
   const current=review.data;
   if(!completed||current?.status!=="deadline_passed"||current.finalisedAt||current.draftFeedbackPresent||attempted.current===current.shareId)return;
   attempted.current=current.shareId;
   prepare.mutate({reportId});
 },[completed,reportId,review.data,prepare.mutate]);
 const finalise=useMutation(orpc.tenantReport.finaliseReview.mutationOptions({onSuccess:()=>{refresh();void cache.invalidateQueries({queryKey:orpc.reports.key()});}}));
 const emailFinal=useMutation(orpc.tenantReport.emailFinal.mutationOptions());
 const redraft=useMutation(orpc.tenantReport.redraft.mutationOptions({onSuccess:()=>{send.reset();setCopied(false);refresh();setConfirmRedraft(false);}}));
 const r=review.data;
 const shareLink=send.data?.url??redraft.data?.url;
 return <Card className="space-y-3 p-4">{(finalise.isPending||pdf.isPending)&&<ReportExportLoader label={finalise.isPending?"Finalising report…":(r?.status==="deadline_passed"||(r?.status==="submitted"&&r.finalisedAt))?"Preparing final PDF…":"Preparing PDF preview…"}/>}<h2 className="font-semibold">Tenant review</h2>
 <p className="text-xs text-ink-500">The tenant has seven days to submit a signed response. The original record is preserved.</p>
 {(!r||r.status!=="deadline_passed")&&<p className="text-sm font-medium">{r?.status==="submitted"?"Signed response received":r?.status==="open"?"Awaiting tenant submission":"Not yet shared"}</p>}
 {r&&(r.status==="open"||r.status==="deadline_passed")&&<TenantReviewDeadline status={r.status} dueAt={r.dueAt} finalisedAt={r.status==="deadline_passed"?r.finalisedAt:null}/>}
 {r?.status==="deadline_passed"&&<>
 <p className="text-sm">{r.draftFeedbackPresent?"The tenant saved feedback but did not submit a signed response. Review this separately before issuing a final report.":"No tenant signature was received. The final PDF records that the review closed without a signed response."}</p>
 {prepare.isPending&&<p className="text-xs text-ink-500" role="status">Preparing the clerk-signed final PDF…</p>}
 {(!r.draftFeedbackPresent||r.finalisedAt)&&<Button disabled={pdf.isPending||prepare.isPending||!completed} variant="outline" onClick={()=>pdf.mutate({reportId})}>{pdf.isPending?"Preparing…":r.finalisedAt?"Download final report":"Prepare and download final report"}</Button>}
 </>}
 {r?.status==="deadline_passed"&&!r.finalisedAt&&(confirmRedraft?<div className="space-y-2"><p className="text-xs">Start a fresh seven-day review. The expired version remains on record, and no email is sent automatically.</p><Button variant="outline" disabled={redraft.isPending} onClick={()=>redraft.mutate({reportId,shareId:r.shareId})}>Create new review link</Button><Button variant="ghost" onClick={()=>setConfirmRedraft(false)}>Cancel</Button></div>:<Button variant="ghost" disabled={prepare.isPending} onClick={()=>setConfirmRedraft(true)}>Restart tenant review</Button>)}
 {r?.status!=="submitted"&&r?.status!=="deadline_passed"&&<><Input aria-label="Tenant email" type="email" placeholder="Tenant email (optional)" value={email} onChange={e=>setEmail(e.target.value)}/><Button disabled={!completed||send.isPending||review.isLoading} onClick={()=>send.mutate({reportId,email:email.trim()||undefined,origin:window.location.origin})}>{send.isPending?"Preparing…":r?.status==="open"?"Renew / resend link":"Send to tenant"}</Button>
 {shareLink&&<><p className="text-xs">{send.data?.emailed?"Email accepted for delivery.":send.data?.emailError??"Private link created."}</p><Input aria-label="Private tenant review link" readOnly value={shareLink}/><Button variant="outline" size="sm" onClick={async()=>{try{await navigator.clipboard.writeText(shareLink);setCopied(true);}catch{setCopied(false);}}}>{copied?"Copied":"Copy private link"}</Button></>}</>}
 {r?.status==="submitted"&&<><p className="text-sm">{r.name} · {r.approval==="approved"?"Approved":r.approval==="with_observations"?"Signed with observations":"Signed response"}</p><p className="text-xs">{new Date(r.submittedAt!).toLocaleString("en-GB")}</p>{r.signatureUrl&&<img alt="Tenant signature" src={r.signatureUrl} className="h-16 object-contain"/>}<p className="text-xs font-medium text-brand-800">Tenant signature locked · {r.finalisedAt?"Final report issued":"Signed response received"}</p>
 <p className="text-xs">{r.groups.filter(g=>g.history.length).length} of {r.groups.length} feedback groups reviewed</p>
 {r.groups.map(g=><div key={g.key} className="space-y-2 rounded-lg border border-ink-200 p-3"><h3 className="font-semibold text-sm">{g.label}</h3>{g.comments.map((c,i)=><p key={i} className="whitespace-pre-wrap text-sm">{c}</p>)}{g.photos.map(p=><figure key={p.assetId}>{p.url?<a href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt={p.caption||"Tenant evidence"} className="max-h-44 w-full object-contain"/></a>:<p>Photo unavailable</p>}<figcaption className="text-xs">{p.caption}</figcaption></figure>)}
 {g.history.map((d,i)=><p key={i} className="text-xs whitespace-pre-wrap"><strong>{d.decision==="accepted"?"Accepted":"Not accepted"}</strong> — {d.reviewer}, {new Date(d.at).toLocaleString("en-GB")}<br/>{d.comment}</p>)}
 {!r.finalisedAt&&<><Textarea aria-label="Review comment" placeholder="Your response / reason" value={notes[g.key]??""} maxLength={5000} onChange={e=>setNotes(n=>({...n,[g.key]:e.target.value}))}/>
 <div className="flex flex-wrap gap-2">{(["accepted","not_accepted"] as const).map(decision=><Button key={decision} size="sm" variant="outline" disabled={decide.isPending||(decision==="not_accepted"&&!notes[g.key]?.trim())} onClick={()=>decide.mutate({reportId,shareId:r.shareId,key:g.key,decision,comment:notes[g.key]??""})}>{decision==="accepted"?"Accept":"Do not accept"}</Button>)}</div></>}</div>)}
 <Button disabled={pdf.isPending||finalise.isPending} variant="outline" onClick={()=>pdf.mutate({reportId})}>{pdf.isPending?"Generating…":r.finalisedAt?"Download final report":"Preview reviewed report"}</Button>
 {!r.finalisedAt&&<Button disabled={finalise.isPending||pdf.isPending||!completed||!r.signatureUrl||r.groups.some(g=>!g.history.length)} onClick={()=>finalise.mutate({reportId,shareId:r.shareId})}>{finalise.isPending?"Finalising…":"Finalise reviewed report"}</Button>}

 {confirmRedraft?<div className="space-y-2"><p className="text-xs">Start a new tenant review. The previous signed response remains on record, but the tenant must sign again. The original inspection stays locked if already finalised.</p><Button variant="outline" disabled={redraft.isPending} onClick={()=>redraft.mutate({reportId,shareId:r.shareId})}>Create new tenant review</Button><Button variant="ghost" onClick={()=>setConfirmRedraft(false)}>Cancel</Button></div>:<Button variant="ghost" onClick={()=>setConfirmRedraft(true)}>Restart tenant signing only</Button>}
 <p className="text-xs text-ink-500">Both signatures and all feedback, including rejected observations, are included in the reviewed report.</p></>}
 {(r?.status==="submitted"||r?.status==="deadline_passed")&&r.finalisedAt&&<div className="space-y-2 rounded-lg border border-ink-200 p-3"><p className="font-semibold text-sm">Send final report by email</p><Input type="email" aria-label="Final report recipient" placeholder="Enter recipient email" value={recipient} onChange={e=>{setRecipient(e.target.value);emailFinal.reset();}}/><Button disabled={emailFinal.isPending||!recipient.trim()} onClick={()=>emailFinal.mutate({reportId,to:recipient.trim()})}>{emailFinal.isPending?"Sending…":"Send final report"}</Button>{emailFinal.isSuccess&&<p className="text-sm text-ok">Email accepted for delivery.</p>}</div>}
 <ErrorNote error={review.error??send.error??decide.error??pdf.error??prepare.error??finalise.error??emailFinal.error??redraft.error}/></Card>
}
