import { and, asc, eq } from "drizzle-orm";
import { db } from "../database";
import { auditLog, tenantAssets } from "../database/schema";
import { latestShare } from "./tenant-store";
import { tenantFeedbackGroups, TENANT_DECLARATION, type TenantSnapshot, type TenantResponse, type TenantDecision } from "./tenant-contract";
import { presignGet } from "./s3";
import { newId } from "./ids";
import { ORPCError } from "@orpc/server";

export async function tenantReviewRecord(reportId:string) {
 const share=await latestShare(reportId);
 if(!share)return null;
 const base={shareId:share.id,sentTo:share.sentTo,sentAt:share.sentAt?.toISOString()??null,snapshotHash:share.snapshotHash,submittedAt:share.submittedAt?.toISOString()??null};
 if(!share.submittedAt)return {...base,status:"open" as const};
 const snapshot=JSON.parse(share.snapshot) as TenantSnapshot;
 const response=JSON.parse(share.response) as TenantResponse;
 const assets=await db.select().from(tenantAssets).where(and(eq(tenantAssets.shareId,share.id),eq(tenantAssets.ready,true)));
 const assetMap=new Map(assets.map(a=>[a.id,a]));
 const events=await db.select().from(auditLog).where(and(eq(auditLog.entityType,"tenant_review"),eq(auditLog.entityId,share.id),eq(auditLog.action,"decision"))).orderBy(asc(auditLog.createdAt),asc(auditLog.id));
 const decisions:TenantDecision[]=events.flatMap(e=>{try{const d=JSON.parse(e.detail??"");return typeof d.key==="string"&&["accepted","not_accepted"].includes(d.decision)?[{...d,at:e.createdAt.toISOString()}]:[];}catch{return [];}});
 const groups=tenantFeedbackGroups(snapshot,response).map(g=>({...g,photos:g.photos.map(p=>({...p,storageKey:assetMap.get(p.assetId)?.kind==="photo"?assetMap.get(p.assetId)!.storageKey:null})),history:decisions.filter(d=>d.key===g.key)}));
 const signature=response.signatureAssetId?assetMap.get(response.signatureAssetId):null;
 return {...base,status:"submitted" as const,name:response.name,approval:response.approval??null,declaration:share.declaration??TENANT_DECLARATION,signatureKey:signature?.kind==="signature"?signature.storageKey:null,groups};
}
export async function tenantReviewForStaff(reportId:string){
 const r=await tenantReviewRecord(reportId);
 if(!r||r.status!=="submitted")return r;
 const {signatureKey,...rest}=r;
 return {...rest,signatureUrl:signatureKey?await presignGet(signatureKey,900):null,groups:await Promise.all(r.groups.map(async g=>({...g,photos:await Promise.all(g.photos.map(async ({storageKey,...p})=>({...p,url:storageKey?await presignGet(storageKey,900):null})))})))};
}
export async function recordTenantDecision(reportId:string,shareId:string,user:{id:string;name:string},input:{key:string;decision:"accepted"|"not_accepted";comment:string}){
 const r=await tenantReviewRecord(reportId);
 if(!r||r.status!=="submitted"||r.shareId!==shareId||!r.groups.some(g=>g.key===input.key))throw new ORPCError("CONFLICT",{message:"Refresh the submitted tenant review before recording a decision."});
 if(input.decision==="not_accepted"&&!input.comment.trim())throw new ORPCError("BAD_REQUEST",{message:"Explain why the observation is not accepted."});
 await db.insert(auditLog).values({id:newId("aud"),entityType:"tenant_review",entityId:shareId,action:"decision",userId:user.id,detail:JSON.stringify({...input,reviewer:user.name})});
 return {ok:true};
}
export type SubmittedTenantReview=Extract<NonNullable<Awaited<ReturnType<typeof tenantReviewRecord>>>,{status:"submitted"}>;
