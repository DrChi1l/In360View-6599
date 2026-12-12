import {describe,expect,it} from "bun:test";
import {createHash} from "node:crypto";
import {Status} from "@apple/app-store-server-library";
import {appleEntitlementWindow} from "../src/api/lib/native-billing-apple";
import {parseGoogleSubscription} from "../src/api/lib/native-billing-google";
const time=Date.UTC(2026,11,9),now=new Date(time),day=86_400_000;
const ownerId="b1d236b1-fae3-427e-861b-b48a45ac71a9";
const input={purchaseToken:"synthetic_test_token",ownerId,test:true};
const active={
  subscriptionState:"SUBSCRIPTION_STATE_ACTIVE",acknowledgementState:"ACKNOWLEDGEMENT_STATE_PENDING",testPurchase:{},
  externalAccountIdentifiers:{obfuscatedExternalAccountId:createHash("sha256").update("in360view:google:"+ownerId).digest("hex")},
  lineItems:[{productId:"tenancy_standard_monthly",expiryTime:new Date(time+day).toISOString(),autoRenewingPlan:{},offerDetails:{basePlanId:"monthly"}}],
};
describe("native sandbox lifecycle rules",()=>{
  it("Apple recognises the paid period and an authenticated grace window",()=>{
    expect(appleEntitlementWindow({status:Status.ACTIVE,now:time,expiresDate:time+day}).active).toBe(true);
    const grace={status:Status.BILLING_GRACE_PERIOD,now:time,expiresDate:time-day};
    expect(appleEntitlementWindow(grace).active).toBe(false);
    expect(appleEntitlementWindow({...grace,gracePeriodExpiresDate:time+day}).effectiveUntil.getTime()).toBe(time+day);
  });
  it("Apple rejects expired, revoked, upgraded and retry-only access",()=>{
    for(const status of [Status.BILLING_RETRY,Status.EXPIRED,Status.REVOKED])expect(appleEntitlementWindow({status,now:time,expiresDate:time+day}).active).toBe(false);
    expect(appleEntitlementWindow({status:Status.ACTIVE,now:time,expiresDate:time+day,revocationDate:time}).active).toBe(false);
    expect(appleEntitlementWindow({status:Status.ACTIVE,now:time,expiresDate:time+day,upgraded:true}).active).toBe(false);
  });
  it("Google retains a cancelled subscription until paid expiry",()=>{
    expect(parseGoogleSubscription({...active,subscriptionState:"SUBSCRIPTION_STATE_CANCELED"},input,now).active).toBe(true);
    expect(parseGoogleSubscription(active,input,new Date(time+day)).active).toBe(false);
  });
  it("Google pending and held purchases cannot be acknowledged; verified active ones can",()=>{
    expect(parseGoogleSubscription(active,input,now).needsAcknowledgement).toBe(true);
    for(const subscriptionState of ["SUBSCRIPTION_STATE_PENDING","SUBSCRIPTION_STATE_ON_HOLD","SUBSCRIPTION_STATE_PAUSED"]){
      const r=parseGoogleSubscription({...active,subscriptionState},input,now);
      expect(r.active).toBe(false);
      expect(r.needsAcknowledgement).toBe(false);
    }
  });
  it("Google rejects another account, live receipts, duplicate line items and promotional offers",()=>{
    expect(()=>parseGoogleSubscription(active,{...input,ownerId:"different"},now)).toThrow();
    expect(()=>parseGoogleSubscription({...active,testPurchase:undefined},input,now)).toThrow();
    expect(()=>parseGoogleSubscription({...active,lineItems:[...active.lineItems,...active.lineItems]},input,now)).toThrow();
    expect(()=>parseGoogleSubscription({...active,lineItems:[{...active.lineItems[0],offerDetails:{basePlanId:"monthly",offerId:"trial"}}]},input,now)).toThrow();
  });
});
