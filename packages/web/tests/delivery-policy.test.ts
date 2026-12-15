import {test,expect} from "bun:test";
import {signatureAllowed,localSigningRoles,finaliseProblem,deliveryProblem} from "../src/api/lib/delivery-policy";
const mid={type:"mid_term",status:"completed",tenantPresent:false,lockedAt:null};
const inv={...mid,type:"check_in"};const clerk={signerRole:"clerk"},tenant={signerRole:"tenant"};
test("mid-term requires no signature; only present tenant may sign",()=>{expect(finaliseProblem(mid,[])).toBeNull();expect(deliveryProblem(mid,[],"final",null)).toBeNull();expect(signatureAllowed(mid,"tenant")).toBeFalse();expect(signatureAllowed({...mid,tenantPresent:true,status:"draft"},"tenant")).toBeTrue();expect(signatureAllowed(mid,"clerk")).toBeFalse();});
test("both inventory roles required for final lock and delivery",()=>{for(const type of ["check_in","check_out"]){const r={...inv,type};expect(finaliseProblem(r,[clerk])).not.toBeNull();expect(finaliseProblem(r,[clerk,tenant])).toBeNull();expect(deliveryProblem(r,[clerk,tenant],"final",null)).not.toBeNull();expect(deliveryProblem({...r,lockedAt:new Date()},[clerk,tenant],"final",null)).toBeNull();}});
test("clerk-only copy works without tenant agreement and does not bypass submitted review",()=>{expect(deliveryProblem(inv,[clerk],"clerk_copy",null)).toBeNull();expect(deliveryProblem(inv,[clerk],"clerk_copy","open")).toBeNull();expect(deliveryProblem(inv,[clerk],"clerk_copy","submitted")).not.toBeNull();expect(deliveryProblem(inv,[clerk,tenant],"clerk_copy",null)).not.toBeNull();expect(deliveryProblem(inv,[],"clerk_copy",null)).not.toBeNull();});

test("standalone inventory requires clerk only, no tenant check-in signature",()=>{const r={...inv,type:"inventory_only"};expect(signatureAllowed(r,"clerk")).toBeTrue();expect(signatureAllowed(r,"tenant")).toBeFalse();expect(finaliseProblem(r,[])).not.toBeNull();expect(finaliseProblem(r,[clerk])).toBeNull();expect(finaliseProblem({...r,status:"draft"},[clerk])).not.toBeNull();expect(deliveryProblem(r,[clerk],"final",null)).not.toBeNull();expect(deliveryProblem({...r,lockedAt:new Date()},[clerk],"final",null)).toBeNull();expect(deliveryProblem(r,[clerk],"clerk_copy",null)).not.toBeNull();});

test("local sign-off hides a signed role and never offers an absent tenant an in-person signature",()=>{
  for(const type of ["check_in","check_out"]){
    const absent={...inv,type};
    const present={...absent,tenantPresent:true};
    expect(localSigningRoles(absent,[],false)).toEqual(["clerk"]);
    expect(localSigningRoles(absent,[clerk],false)).toEqual([]);
    expect(localSigningRoles(present,[clerk],false)).toEqual(["tenant"]);
    expect(localSigningRoles(present,[clerk],true)).toEqual([]);
    expect(localSigningRoles(present,[clerk,tenant],false)).toEqual([]);
    expect(localSigningRoles({...present,lockedAt:new Date()},[],false)).toEqual([]);
  }
});
