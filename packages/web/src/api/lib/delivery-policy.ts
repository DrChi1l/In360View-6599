export type DeliveryMode="final"|"clerk_copy";
type ReportState={type:string;status:string;tenantPresent:boolean;lockedAt:unknown};
type Signature={signerRole:string};
export function signatureAllowed(report:ReportState,role:string){
 if(report.lockedAt)return false;
 if(report.type==="mid_term")return role==="tenant"&&report.tenantPresent;
 if(report.type==="inventory_only")return report.status==="completed"&&role==="clerk";
 return report.status==="completed"&&(role==="clerk"||(role==="tenant"&&report.tenantPresent));
}
export function localSigningRoles(report:ReportState,signatures:readonly Signature[],remoteReview:boolean){
 const signed=new Set(signatures.map(s=>s.signerRole));
 return (["clerk","tenant"] as const).filter(role=>signatureAllowed(report,role)&&!signed.has(role)&&(role!=="tenant"||!remoteReview));
}
export function finaliseProblem(report:ReportState,signatures:readonly Signature[]){
 if(report.status==="draft")return "Complete the inspection first.";
 if(report.type==="mid_term")return null;
 const roles=new Set(signatures.map(s=>s.signerRole));
 if(report.type==="inventory_only")return roles.has("clerk")?null:"The inventory clerk must sign before finalising this inventory-only report.";
 return roles.has("clerk")&&roles.has("tenant")?null:"Both the inventory clerk and tenant must sign to finalise. You can issue a clerk-signed copy without tenant agreement.";
}
export function deliveryProblem(report:ReportState,signatures:readonly Signature[],mode:DeliveryMode,review:"open"|"submitted"|"finalised"|"deadline_passed"|"finalised_no_response"|null){
 if(report.status==="draft")return "Complete the inspection before emailing it.";
 const roles=new Set(signatures.map(s=>s.signerRole));
 if(mode==="clerk_copy"){
  if(review==="deadline_passed"||review==="finalised_no_response")return "Use the final report prepared after the tenant review deadline.";
  if(report.type==="mid_term"||report.type==="inventory_only")return "Use normal final report delivery for this inspection type.";
  if(review==="submitted"||review==="finalised")return "Use the reviewed report; a tenant response has already been submitted.";
  if(!roles.has("clerk")||roles.has("tenant"))return "A clerk-signed copy requires the clerk signature and no tenant signature.";
  return null;
 }
 if(review==="deadline_passed")return "Prepare the final no-response PDF before emailing.";
 if(review==="finalised_no_response")return report.lockedAt&&roles.has("clerk")&&!roles.has("tenant")?null:"The clerk-signed no-response PDF is not yet finalised.";
 if(review==="open"||review==="submitted")return "Complete and finalise the tenant review before emailing the final inspection.";
 if(report.type==="mid_term")return null;
 if(report.type==="inventory_only")return roles.has("clerk")&&report.lockedAt?null:"Sign and finalise the inventory-only report before emailing.";
 if(!roles.has("clerk")||!roles.has("tenant"))return "Both signatures are required for final delivery. Use the clerk-signed copy option if the tenant has not signed.";
 if(!report.lockedAt)return "Finalise and lock the signed inventory before emailing.";
 return null;
}
