/** Native subscriptions for the future landlord plans. The one-off agreement is a separate product. */
export const nativePlans = {
  tenancy_standard_monthly: { title:"Standard", included:"Landlord portal, move-in checklist, and document sharing." },
  tenancy_premium_monthly: { title:"Premium", included:"Everything in Standard, plus online signing for uploaded agreements and separate signed receipts." },
} as const;
export type NativePlanSku = keyof typeof nativePlans;
export const isNativePlanSku=(id:unknown):id is NativePlanSku=>typeof id==="string"&&Object.hasOwn(nativePlans,id);
export const nativePlanSkus=Object.keys(nativePlans) as NativePlanSku[];
export type NativeProvider="apple"|"google";
export const googleMonthlyBasePlan="monthly";

export function nativeBillingSandboxAllowed(env:{VERCEL_ENV?:string;NATIVE_BILLING_SANDBOX?:string;NATIVE_BILLING_SANDBOX_IDS?:string}, ownerId:string, role?:string|null) {
  return env.VERCEL_ENV==="preview"&&env.NATIVE_BILLING_SANDBOX==="1"&&role==="landlord"&&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(ownerId)&&
    (env.NATIVE_BILLING_SANDBOX_IDS??"").split(",").some(id=>id.trim()===ownerId);
}

/** A Play test build offers the configured UK monthly base plan, not arbitrary trial/promo offers. */
export function monthlyGoogleOffer<T extends {basePlanId?:string|null;offerId?:string|null;offerToken?:string|null}>(offers:readonly T[]|null|undefined) {
  const matches=offers?.filter(o=>o.basePlanId===googleMonthlyBasePlan&&!o.offerId&&o.offerToken);
  return matches?.length===1?matches[0]:undefined;
}

/** No receipt can grant access based on client-supplied SKU, state, date or app account identity. */
export function acceptedNativeTestReceipt(r:{test:boolean;active:boolean;productId:string;effectiveUntil:Date},now=new Date()) {
  return r.test&&r.active&&isNativePlanSku(r.productId)&&Number.isFinite(r.effectiveUntil.getTime())&&r.effectiveUntil>now;
}
