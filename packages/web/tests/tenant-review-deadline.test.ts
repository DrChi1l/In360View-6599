import {expect,test} from "bun:test";
import {reviewDeadlinePassed,tenantReviewDueAt,unsubmittedFeedback} from "../src/api/lib/tenant-review-deadline";
import {deliveryProblem} from "../src/api/lib/delivery-policy";

test("exact 168-hour review window including UK clock change",()=>{
 const start=new Date("2027-03-24T20:16:00Z");
 const reviewDueAt=tenantReviewDueAt(start);
 expect(reviewDueAt.toISOString()).toBe("2027-03-31T20:16:00.000Z");
 expect(reviewDeadlinePassed({reviewDueAt,submittedAt:null},new Date(+reviewDueAt-1))).toBe(false);
 expect(reviewDeadlinePassed({reviewDueAt,submittedAt:null},reviewDueAt)).toBe(true);
 expect(reviewDeadlinePassed({reviewDueAt,submittedAt:new Date(+reviewDueAt-1)},new Date(+reviewDueAt+1))).toBe(false);
 expect(reviewDeadlinePassed({reviewDueAt:null,submittedAt:null},new Date("2040-01-01"))).toBe(false);
});

test("unsubmitted remarks, photos, ink and flagged objections block automatic release",()=>{
 const empty={comments:[],photos:[]};
 expect(unsubmittedFeedback(empty)).toBe(false);
 expect(unsubmittedFeedback({...empty,comments:[{}]})).toBe(true);
 expect(unsubmittedFeedback({...empty,photos:[{}]})).toBe(true);
 expect(unsubmittedFeedback({...empty,signatureAssetId:"draft-ink"})).toBe(true);
 expect(unsubmittedFeedback({...empty,approval:"with_observations"})).toBe(true);
});

test("final delivery remains guarded without fabricating tenant agreement",()=>{
 const base={type:"check_in",status:"completed",tenantPresent:false,lockedAt:null};
 const clerk=[{signerRole:"clerk"}],locked={...base,lockedAt:new Date()};
 expect(deliveryProblem(base,clerk,"final","open")).toBeTruthy();
 expect(deliveryProblem(base,clerk,"final","deadline_passed")).toBeTruthy();
 expect(deliveryProblem(locked,clerk,"final","finalised_no_response")).toBeNull();
 expect(deliveryProblem(locked,[],"final","finalised_no_response")).toBeTruthy();
 expect(deliveryProblem(locked,clerk,"final",null)).toBeTruthy();
});
