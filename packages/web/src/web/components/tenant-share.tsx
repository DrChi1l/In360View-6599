import { useEffect,useRef,useState } from "react";
import { useQuery,useMutation,useQueryClient } from "@tanstack/react-query";
import { Button } from "./ui/button";
import { Card,Input,Textarea } from "./ui/field";
import { ReportExportLoader } from "./report-export-loader";
import { TenantReviewDeadline } from "./tenant-review-deadline";
import { ErrorNote } from "./empty-state";
import { orpc } from "../lib/api";
export function TenantShare({reportId,completed,canInvite,clerkSigned,locked,email:initialEmail}:{reportId:string;completed:boolean;canInvite:boolean;clerkSigned:boolean;locked:boolean;email?:string|null}){
 const cache=useQueryClient();
 const review=useQuery(orpc.tenantReport.staffReview.queryOptions({input:{reportId},refetchInterval:30000}));
 const [email,setEmail]=useState(initialEmail??"");
 const [notes,setNotes]=useState<Record<string,string>>({});
 const [preparedPreview,setPreparedPreview]=useState<{key:string;url:string}|null>(null);
 const [openedPreview,setOpenedPreview]=useState<string|null>(null);
 const [recipient,setRecipient]=useState("");

 const refresh=()=>{void cache.invalidateQueries({queryKey:orpc.tenantReport.key()});};
 const r=review.data;
 const reviewKey=r?.status==="submitted"?JSON.stringify([r.shareId,r.submittedAt,r.groups.map(g=>g.history)]):null;
 const previewUrl=preparedPreview?.key===reviewKey?preparedPreview?.url:null;
 const reviewDecided=r?.status==="submitted" && r.groups.every(g=>g.history.length>0);
 const mayApprove=!locked&&completed&&clerkSigned&&reviewDecided&&Boolean(reviewKey&&openedPreview===reviewKey);

 const send=useMutation(orpc.tenantReport.publish.mutationOptions({onSuccess:refresh}));
 const testEmail=useMutation(orpc.tenantReport.testEmail.mutationOptions());
 const decide=useMutation(orpc.tenantReport.decide.mutationOptions({onSuccess:refresh}));
 const pdf=useMutation(orpc.tenantReport.reviewedPdf.mutationOptions({onSuccess:result=>{
   const status=review.data?.status;
   if(status==="deadline_passed"){refresh();void cache.invalidateQueries({queryKey:orpc.reports.key()});}
   if(status==="deadline_passed"||(status==="submitted"&&review.data?.finalisedAt))window.location.assign(result.downloadUrl);
 }}));
 const preview=useMutation(orpc.tenantReport.reviewedPdf.mutationOptions({onSuccess:(result)=>{
   if(reviewKey){setPreparedPreview({key:reviewKey,url:result.url});setOpenedPreview(null);}

 }}));
 const prepare=useMutation(orpc.tenantReport.reviewedPdf.mutationOptions({onSuccess:()=>{refresh();void cache.invalidateQueries({queryKey:orpc.reports.key()});}}));
 const attempted=useRef<string|null>(null);
 useEffect(()=>{
   const current=review.data;
   if(!completed||!clerkSigned||locked||current?.status!=="deadline_passed"||current.finalisedAt||current.draftFeedbackPresent||attempted.current===current.shareId)return;
   attempted.current=current.shareId;
   prepare.mutate({reportId});
 },[completed,clerkSigned,locked,reportId,review.data,prepare.mutate]);
 const finalise=useMutation(orpc.tenantReport.finaliseReview.mutationOptions({onSuccess:()=>{refresh();void cache.invalidateQueries({queryKey:orpc.reports.key()});}}));
 const emailFinal=useMutation(orpc.tenantReport.emailFinal.mutationOptions());
 const receipt=send.data?.emailed?(send.data.sentTo??email.trim()):r?.invitationAcceptedAt?r.sentTo:null;
 return <Card id="tenant-review" className="scroll-mt-24 space-y-3 p-4">{(finalise.isPending||pdf.isPending||preview.isPending)&&<ReportExportLoader label={finalise.isPending?"Approving and finalising…":preview.isPending?"Preparing PDF for approval…":"Preparing final PDF…"}/>}<h2 className="font-semibold">Tenant review</h2>
 <p className="text-xs text-ink-500">The tenant has seven days to submit a signed response. The original record is preserved.</p>
 {completed&&<div className="rounded-lg border border-ink-200 p-3 space-y-2">
  <h3 className="text-sm font-semibold">Try the tenant email first</h3>
  <p className="text-xs text-ink-500">Send a private test to your own account email. It shows this inspection, expires after 24 hours, and cannot create a real tenant receipt or signature.</p>
  <Button type="button" variant="outline" disabled={testEmail.isPending} onClick={()=>testEmail.mutate({reportId})}>{testEmail.isPending?"Sending test…":"Send test email to myself"}</Button>
  {testEmail.isSuccess&&<p role="status" className="text-xs text-ok">Test email accepted for delivery to {testEmail.data.sentTo}. The real report is unchanged.</p>}
  <ErrorNote error={testEmail.error}/>
 </div>}
 {(!r||r.status!=="deadline_passed")&&<p role="status" className="text-sm font-medium">{r?.status==="submitted"?"Signed response received":r?.status==="open"?"Awaiting tenant submission":"Not yet shared"}</p>}
 {r&&(r.status==="open"||r.status==="deadline_passed")&&<TenantReviewDeadline status={r.status} dueAt={r.dueAt} finalisedAt={r.status==="deadline_passed"?r.finalisedAt:null}/>}
 {r?.status==="deadline_passed"&&<>
 <p className="text-sm">{r.draftFeedbackPresent?"The tenant saved feedback but did not submit a signed response. Review this separately before issuing a final report.":"No tenant signature was received. The final PDF records that the review closed without a signed response."}</p>
 {prepare.isPending&&<p className="text-xs text-ink-500" role="status">Preparing the clerk-signed final PDF…</p>}
 {(!r.draftFeedbackPresent||r.finalisedAt)&&<Button disabled={pdf.isPending||prepare.isPending||!completed} variant="outline" onClick={()=>pdf.mutate({reportId})}>{pdf.isPending?"Preparing…":r.finalisedAt?"Download final report":"Prepare and download final report"}</Button>}
 </>}
 {r?.status==="deadline_passed"&&!r.finalisedAt&&<p className="text-xs text-ink-500">To ask the tenant to sign again, use Re-draft report. This version stays on record.</p>}
 {canInvite&&!locked&&r?.status!=="submitted"&&r?.status!=="deadline_passed"&&
 <form className="space-y-2" onSubmit={event=>{event.preventDefault();if(completed&&clerkSigned&&!send.isPending&&!review.isError&&email.trim())send.mutate({reportId,email:email.trim(),origin:window.location.origin});}}>
  <Input aria-label="Tenant email" type="email" value={email} required placeholder="Tenant email address" onChange={e=>{setEmail(e.target.value);send.reset();}}/>
  {!clerkSigned&&<p className="text-xs text-ink-500">Save the clerk signature before emailing the tenant.</p>}
  <Button type="submit" disabled={!completed||!clerkSigned||send.isPending||review.isLoading||review.isError||!email.trim()}>{send.isPending?"Sending…":r?.status==="open"?"Resend signing link by email":"Email signing link to tenant"}</Button>
 </form>}
 {receipt&&<p className="text-xs text-ok" role="status">Email accepted for delivery to {receipt}.</p>}
 {r?.receiptConfirmedAt&&<p className="text-xs text-ok" role="status">Recipient acknowledged receipt {new Date(r.receiptConfirmedAt).toLocaleString("en-GB",{timeZone:"Europe/London"})} UK time (not a signature).</p>}
 {send.data&&!send.data.emailed&&<p className="text-xs text-danger" role="alert">{send.data.emailError??"Email was not sent. Check the address and try again."}</p>}
 {r?.status==="submitted"&&<><p className="text-sm">{r.name} · {r.approval==="approved"?"Approved":r.approval==="with_observations"?"Signed with observations":"Signed response"}</p><p className="text-xs">{new Date(r.submittedAt!).toLocaleString("en-GB")}</p>{r.signatureUrl&&<img alt="Tenant signature" src={r.signatureUrl} className="h-16 object-contain"/>}<p className="text-xs font-medium text-brand-800">Tenant signature locked · {r.finalisedAt?"Final report issued":"Signed response received"}</p>
 <p className="text-xs">{r.groups.filter(g=>g.history.length).length} of {r.groups.length} feedback groups reviewed</p>
 {r.groups.map(g=><div key={g.key} className="space-y-2 rounded-lg border border-ink-200 p-3"><h3 className="font-semibold text-sm">{g.label}</h3>{g.comments.map((c,i)=><p key={i} className="whitespace-pre-wrap text-sm">{c}</p>)}{g.photos.map(p=><figure key={p.assetId}>{p.url?<a href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt={p.caption||"Tenant evidence"} className="max-h-44 w-full object-contain"/></a>:<p>Photo unavailable</p>}<figcaption className="text-xs">{p.caption}</figcaption></figure>)}
 {g.history.map((d,i)=><p key={i} className="text-xs whitespace-pre-wrap"><strong>{d.decision==="accepted"?"Accepted":"Not accepted"}</strong> — {d.reviewer}, {new Date(d.at).toLocaleString("en-GB")}<br/>{d.comment}</p>)}
 {!r.finalisedAt&&!locked&&<><Textarea aria-label="Review comment" placeholder="Your response / reason" value={notes[g.key]??""} maxLength={5000} onChange={e=>setNotes(n=>({...n,[g.key]:e.target.value}))}/>
 <div className="flex flex-wrap gap-2">{(["accepted","not_accepted"] as const).map(decision=><Button key={decision} size="sm" variant="outline" disabled={decide.isPending||(decision==="not_accepted"&&!notes[g.key]?.trim())} onClick={()=>decide.mutate({reportId,shareId:r.shareId,key:g.key,decision,comment:notes[g.key]??""})}>{decision==="accepted"?"Accept":"Do not accept"}</Button>)}</div></>}</div>)}
 {r.finalisedAt?<Button variant="outline" disabled={pdf.isPending} onClick={()=>pdf.mutate({reportId})}>Download final report</Button>:!locked&&<>
  {!clerkSigned&&<p className="text-xs text-ink-500">The tenant signature is on file. Save the outstanding clerk signature.</p>}
  {!reviewDecided&&<p className="text-xs text-ink-500">Review each tenant observation before preparing the PDF.</p>}
  <Button disabled={preview.isPending||finalise.isPending||!completed||!clerkSigned||!reviewDecided||!r.signatureUrl} variant="outline" onClick={()=>preview.mutate({reportId})}>{preview.isPending?"Preparing…":"Prepare PDF for approval"}</Button>
  {previewUrl&&<a className="block w-fit text-sm font-medium text-brand-800 underline" href={previewUrl} target="_blank" rel="noreferrer" onClick={()=>setOpenedPreview(reviewKey)}>Open PDF to review</a>}
  <Button disabled={finalise.isPending||preview.isPending||!mayApprove||!r.signatureUrl} onClick={()=>finalise.mutate({reportId,shareId:r.shareId})}>{finalise.isPending?"Finalising…":"Approve and finalise report"}</Button>
  <p className="text-xs text-ink-500">Approval keeps both signatures on this report. To collect new signatures, use Re-draft report.</p>
 </>}
 <p className="text-xs text-ink-500">Both signatures and all feedback, including rejected observations, are included in the reviewed report.</p></>}
 {(r?.status==="submitted"||r?.status==="deadline_passed")&&r.finalisedAt&&<div className="space-y-2 rounded-lg border border-ink-200 p-3"><p className="font-semibold text-sm">Send final report by email</p><Input type="email" aria-label="Final report recipient" placeholder="Enter recipient email" value={recipient} onChange={e=>{setRecipient(e.target.value);emailFinal.reset();}}/><Button disabled={emailFinal.isPending||!recipient.trim()} onClick={()=>emailFinal.mutate({reportId,to:recipient.trim()})}>{emailFinal.isPending?"Sending…":"Send final report"}</Button>{emailFinal.isSuccess&&<p className="text-sm text-ok">Email accepted for delivery.</p>}</div>}
 <ErrorNote error={review.error??send.error??decide.error??pdf.error??preview.error??prepare.error??finalise.error??emailFinal.error}/></Card>
}

