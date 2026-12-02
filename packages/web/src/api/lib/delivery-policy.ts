export type DeliveryMode="final"|"clerk_copy";
type ReportState={type:string;status:string;tenantPresent:boolean;lockedAt:unknown};
type Signature={signerRole:string};
export function signatureAllowed(report:ReportState,role:string){
 if(report.lockedAt)return false;
 if(report.type==="mid_term")return role==="tenant"&&report.tenantPresent;
 return report.status==="completed";
}
export function finaliseProblem(report:ReportState,signatures:readonly Signature[]){
 if(report.status==="draft")return "Complete the inspection first.";
 if(report.type==="mid_term")return null;
 const roles=new Set(signatures.map(s=>s.signerRole));
 return roles.has("clerk")&&roles.has("tenant")?null:"Both the inventory clerk and tenant must sign to finalise. You can issue a clerk-signed copy without tenant agreement.";
}
export function deliveryProblem(report:ReportState,signatures:readonly Signature[],mode:DeliveryMode,review:"open"|"submitted"|"finalised"|null){
 if(report.status==="draft")return "Complete the inspection before emailing it.";
 const roles=new Set(signatures.map(s=>s.signerRole));
 if(mode==="clerk_copy"){
  if(report.type==="mid_term")return "Use normal report delivery for mid-term inspections.";
  if(review==="submitted"||review==="finalised")return "Use the reviewed report; a tenant response has already been submitted.";
  if(!roles.has("clerk")||roles.has("tenant"))return "A clerk-signed copy requires the clerk signature and no tenant signature.";
  return null;
 }
 if(review==="open"||review==="submitted")return "Complete and finalise the tenant review before emailing the final inspection.";
 if(report.type==="mid_term")return null;
 if(!roles.has("clerk")||!roles.has("tenant"))return "Both signatures are required for final delivery. Use the clerk-signed copy option if the tenant has not signed.";
 if(!report.lockedAt)return "Finalise and lock the signed inventory before emailing.";
 return null;
}
