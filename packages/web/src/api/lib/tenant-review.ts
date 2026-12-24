import { reviewDeadlinePassed,unsubmittedFeedback } from "./tenant-review-deadline";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../database";
import { auditLog, tenantAssets, tenantReports } from "../database/schema";
import { latestShare, tenantInvitationAcceptedAt, tenantReceiptAt, type ReviewReader } from "./tenant-store";
import { tenantFeedbackGroups, TENANT_DECLARATION, type TenantSnapshot, type TenantResponse, type TenantDecision } from "./tenant-contract";
import { presignGet } from "./s3";
import { newId } from "./ids";
import { ORPCError } from "@orpc/server";

export async function tenantReviewRecord(reportId:string, reader:ReviewReader=db) {
 const share=await latestShare(reportId,reader);
 if(!share)return null;
 const base={invitationAcceptedAt:await tenantInvitationAcceptedAt(share,reader),receiptConfirmedAt:await tenantReceiptAt(share,reader),shareId:share.id,sentTo:share.sentTo,sentAt:share.sentAt?.toISOString()??null,snapshotHash:share.snapshotHash,submittedAt:share.submittedAt?.toISOString()??null,dueAt:share.reviewDueAt?.toISOString()??null};
 if(!share.submittedAt){
  if(!reviewDeadlinePassed(share))return {...base,status:"open" as const};
  const event=(await reader.select().from(auditLog).where(and(eq(auditLog.entityType,"tenant_review"),eq(auditLog.entityId,share.id),eq(auditLog.action,"finalised_no_response"))).limit(1))[0];
  const finalRecord=event?JSON.parse(event.detail??"null") as {key:string;at:string}:null;
  return {...base,status:"deadline_passed" as const,draftFeedbackPresent:unsubmittedFeedback(JSON.parse(share.response) as TenantResponse),finalRecord};
 }
 const snapshot=JSON.parse(share.snapshot) as TenantSnapshot;
 const response=JSON.parse(share.response) as TenantResponse;
 const assets=await reader.select().from(tenantAssets).where(and(eq(tenantAssets.shareId,share.id),eq(tenantAssets.ready,true)));
 const assetMap=new Map(assets.map(a=>[a.id,a]));
 const events=await reader.select().from(auditLog).where(and(eq(auditLog.entityType,"tenant_review"),eq(auditLog.entityId,share.id),eq(auditLog.action,"decision"))).orderBy(asc(auditLog.createdAt),asc(auditLog.id));
 const decisions:TenantDecision[]=events.flatMap(e=>{try{const d=JSON.parse(e.detail??"");return typeof d.key==="string"&&["accepted","not_accepted"].includes(d.decision)?[{...d,at:e.createdAt.toISOString()}]:[];}catch{return [];}});
 const finalEvent=(await reader.select().from(auditLog).where(and(eq(auditLog.entityType,"tenant_review"),eq(auditLog.entityId,share.id),eq(auditLog.action,"finalised"))).orderBy(asc(auditLog.createdAt)).limit(1))[0];
 const finalRecord=finalEvent?JSON.parse(finalEvent.detail??"null") as {key:string;at:string}:null;
 const groups=tenantFeedbackGroups(snapshot,response).map(g=>({...g,photos:g.photos.map(p=>({...p,storageKey:assetMap.get(p.assetId)?.kind==="photo"?assetMap.get(p.assetId)!.storageKey:null})),history:decisions.filter(d=>d.key===g.key)}));
 const signature=response.signatureAssetId?assetMap.get(response.signatureAssetId):null;
 return {...base,status:"submitted" as const,name:response.name,approval:response.approval??null,declaration:share.declaration??TENANT_DECLARATION,signatureKey:signature?.kind==="signature"?signature.storageKey:null,groups,finalRecord};
}
export async function tenantReviewForStaff(reportId:string){
 const r=await tenantReviewRecord(reportId);
 if(r?.status==="deadline_passed"){const {finalRecord,...rest}=r;return {...rest,finalisedAt:finalRecord?.at??null};}
 if(!r||r.status!=="submitted")return r;
 const {signatureKey,finalRecord,...rest}=r;
 return {...rest,finalisedAt:finalRecord?.at??null,signatureUrl:signatureKey?await presignGet(signatureKey,900):null,groups:await Promise.all(r.groups.map(async g=>({...g,photos:await Promise.all(g.photos.map(async ({storageKey,...p})=>({...p,url:storageKey?await presignGet(storageKey,900):null})))})))};
}
export async function recordTenantDecision(reportId:string,shareId:string,user:{id:string;name:string},input:{key:string;decision:"accepted"|"not_accepted";comment:string}){
 const r=await tenantReviewRecord(reportId);
 if(!r||r.status!=="submitted"||r.shareId!==shareId||!r.groups.some(g=>g.key===input.key))throw new ORPCError("CONFLICT",{message:"Refresh the submitted tenant review before recording a decision."});
 if(input.decision==="not_accepted"&&!input.comment.trim())throw new ORPCError("BAD_REQUEST",{message:"Explain why the observation is not accepted."});
 await db.transaction(async tx=>{
   await tx.select({id:tenantReports.id}).from(tenantReports).where(eq(tenantReports.id,shareId)).for("update");
   const current=await latestShare(reportId,tx);
   if(current?.id!==shareId)throw new ORPCError("CONFLICT",{message:"This review has been redrafted."});
   const [final]=await tx.select({id:auditLog.id}).from(auditLog).where(and(eq(auditLog.entityType,"tenant_review"),eq(auditLog.entityId,shareId),eq(auditLog.action,"finalised"))).limit(1);
   if(final)throw new ORPCError("CONFLICT",{message:"The review is finalised. Redraft it to make further decisions."});
   await tx.insert(auditLog).values({id:newId("aud"),entityType:"tenant_review",entityId:shareId,action:"decision",userId:user.id,detail:JSON.stringify({...input,reviewer:user.name})});
 });
 return {ok:true};
}
export type SubmittedTenantReview=Extract<NonNullable<Awaited<ReturnType<typeof tenantReviewRecord>>>,{status:"submitted"}>;

