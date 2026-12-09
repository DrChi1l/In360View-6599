import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ORPCError } from "@orpc/server";
import { db } from "../database";
import { nativeBillingTestReceipts as receipts } from "../database/native-billing-schema";
import { authed } from "../middleware/auth";
import { acceptedNativeTestReceipt, nativeBillingSandboxAllowed, nativePlanSkus } from "../../shared/native-billing";
import { verifyAppleSubscription } from "../lib/native-billing-apple";
import { acknowledgeGoogleSubscription, verifyGoogleSubscription } from "../lib/native-billing-google";

const appleConfig=()=>Boolean(process.env.APPLE_IAP_PRIVATE_KEY&&process.env.APPLE_IAP_KEY_ID&&process.env.APPLE_IAP_ISSUER_ID&&process.env.APPLE_IAP_ROOT_CA_BASE64);
const googleConfig=()=>Boolean(process.env.GOOGLE_IAP_SERVICE_ACCOUNT_JSON);
const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
function canTest(user:{id:string;role?:string|null}) {return nativeBillingSandboxAllowed({VERCEL_ENV:process.env.VERCEL_ENV,NATIVE_BILLING_SANDBOX:process.env.NATIVE_BILLING_SANDBOX,NATIVE_BILLING_SANDBOX_IDS:process.env.NATIVE_BILLING_SANDBOX_IDS},user.id,user.role);}
const verifyInput=z.discriminatedUnion("provider",[
  z.object({provider:z.literal("apple"),transactionId:z.string().regex(/^\d{1,32}$/)}).strict(),
  z.object({provider:z.literal("google"),purchaseToken:z.string().min(12).max(4096).regex(/^[A-Za-z0-9_.~+\/=:-]+$/)}).strict(),
]);

export const nativeBilling={
  catalog:authed.handler(({context})=>{
    if(!canTest(context.user))return {sandbox:false as const};
    return {sandbox:true as const,skus:nativePlanSkus,
      apple:appleConfig()?{appAccountToken:context.user.id}:null,
      google:googleConfig()?{obfuscatedAccountId:digest("in360view:google:"+context.user.id)}:null,
    };
  }),
  verifyTestPurchase:authed.input(verifyInput).handler(async({context,input})=>{
    if(!canTest(context.user)||(input.provider==="apple"?!appleConfig():!googleConfig()))throw new ORPCError("NOT_FOUND");
    const ownerId=context.user.id;
    try {
      const verified=input.provider==="apple"
        ? await verifyAppleSubscription({transactionId:input.transactionId,ownerId,test:true})
        : await verifyGoogleSubscription({purchaseToken:input.purchaseToken,ownerId,test:true});
      if(!acceptedNativeTestReceipt(verified))return {recorded:false as const};
      const purchaseKey=digest(input.provider+":"+verified.purchaseKey);
      const [row]=await db.insert(receipts).values({provider:input.provider,purchaseKey,ownerId,productId:verified.productId,validUntil:verified.effectiveUntil,verifiedAt:new Date()})
        .onConflictDoUpdate({
          target:[receipts.provider,receipts.purchaseKey],
          set:{productId:verified.productId,validUntil:verified.effectiveUntil,verifiedAt:new Date()},
          setWhere:and(eq(receipts.ownerId,ownerId),eq(receipts.provider,input.provider)),
        }).returning({ownerId:receipts.ownerId});
      if(row?.ownerId!==ownerId)return {recorded:false as const};
      if(input.provider==="google"&&"needsAcknowledgement" in verified&&verified.needsAcknowledgement)
        await acknowledgeGoogleSubscription({purchaseToken:input.purchaseToken,productId:verified.productId});
      return {recorded:true as const,productId:verified.productId,validUntil:verified.effectiveUntil};
    } catch {
      // Provider responses and raw tokens must never be returned or emitted in logs.
      throw new ORPCError("SERVICE_UNAVAILABLE",{message:"Could not verify this store transaction. Try Restore after checking your connection."});
    }
  }),
};
