import { describe, expect, it } from "bun:test";
import { acceptedNativeTestReceipt, monthlyGoogleOffer, nativeBillingSandboxAllowed } from "../src/shared/native-billing";
const user="b1d236b1-fae3-427e-861b-b48a45ac71a9";
const env={VERCEL_ENV:"preview",NATIVE_BILLING_SANDBOX:"1",NATIVE_BILLING_SANDBOX_IDS:user};
describe("native billing sandbox guardrails",()=>{
  it("denies production even if explicitly enabled and denies other accounts",()=>{
    expect(nativeBillingSandboxAllowed(env,user,"landlord")).toBe(true);
    expect(nativeBillingSandboxAllowed({...env,VERCEL_ENV:"production"},user,"landlord")).toBe(false);
    expect(nativeBillingSandboxAllowed({...env,NATIVE_BILLING_SANDBOX:"0"},user,"landlord")).toBe(false);
    expect(nativeBillingSandboxAllowed(env,user,"agency")).toBe(false);
    expect(nativeBillingSandboxAllowed(env,"fb26c95a-415c-428f-b4ce-0a42df097dd1","landlord")).toBe(false);
  });
  it("only accepts current sandbox receipts for exactly the listed subscriptions",()=>{
    const r={test:true,active:true,productId:"tenancy_standard_monthly",effectiveUntil:new Date("2027-01-02")}, now=new Date("2027-01-01");
    expect(acceptedNativeTestReceipt(r,now)).toBe(true);
    expect(acceptedNativeTestReceipt({...r,test:false},now)).toBe(false);
    expect(acceptedNativeTestReceipt({...r,active:false},now)).toBe(false);
    expect(acceptedNativeTestReceipt({...r,productId:"tenancy_agreement"},now)).toBe(false);
    expect(acceptedNativeTestReceipt({...r,effectiveUntil:now},now)).toBe(false);
  });
  it("rejects trial and duplicated Google offers rather than guessing",()=>{
    const base={basePlanId:"monthly",offerToken:"token"},trial={...base,offerId:"trial"};
    expect(monthlyGoogleOffer([trial,base])).toEqual(base);
    expect(monthlyGoogleOffer([trial])).toBeUndefined();
    expect(monthlyGoogleOffer([base,base])).toBeUndefined();
  });
});
