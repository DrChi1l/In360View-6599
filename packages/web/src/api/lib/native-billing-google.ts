import { createHash } from 'node:crypto';
import { ORPCError } from '@orpc/server';
import { JWT } from 'google-auth-library';
import { z } from 'zod';

const publisher = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/uk.co.in360view.app/purchases';
const digest = (raw: string) => createHash('sha256').update(raw).digest('hex');
const credential = z.object({client_email:z.string().min(1), private_key:z.string().min(1)});
const product = z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,199}$/);
const token = z.string().min(1).max(8192).regex(/^[A-Za-z0-9_~.+=/-]+$/);
const state = z.enum(['SUBSCRIPTION_STATE_PENDING','SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_PAUSED','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_ON_HOLD','SUBSCRIPTION_STATE_CANCELED','SUBSCRIPTION_STATE_EXPIRED','SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED']);
const body = z.object({
  subscriptionState:state,
  acknowledgementState:z.enum(['ACKNOWLEDGEMENT_STATE_PENDING','ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED']),
  testPurchase:z.object({}).nullish(),
  externalAccountIdentifiers:z.object({obfuscatedExternalAccountId:z.string()}),
  lineItems:z.array(z.object({productId:product,expiryTime:z.string().optional(),autoRenewingPlan:z.object({}).optional(),offerDetails:z.object({basePlanId:z.string(),offerId:z.string().optional()}).optional()})).length(1),
});
const denied = () => new ORPCError('BAD_REQUEST', {message:'Google Play could not verify this subscription for your account.'});
const unavailable = () => new ORPCError('SERVICE_UNAVAILABLE', {message:'Google Play verification is temporarily unavailable.'});
const canAccess = new Set(['SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_CANCELED']);

export function parseGoogleSubscription(raw:unknown, input:{purchaseToken:string;ownerId:string;test:boolean}, now=new Date()) {
  const result=body.safeParse(raw);
  if(!result.success) throw denied();
  const d=result.data;
  const test=d.testPurchase != null;
  if(test!==input.test || d.externalAccountIdentifiers.obfuscatedExternalAccountId!==digest('in360view:google:'+input.ownerId)) throw denied();
  const item=d.lineItems[0]!;
  const pending=d.subscriptionState==='SUBSCRIPTION_STATE_PENDING'||d.subscriptionState==='SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED';
  if(!pending && (!item.autoRenewingPlan || !item.expiryTime || item.offerDetails?.basePlanId!=="monthly" || item.offerDetails.offerId)) throw denied();
  const effectiveUntil=item.expiryTime ? new Date(item.expiryTime) : new Date(0);
  if(!Number.isFinite(effectiveUntil.getTime())) throw denied();
  const active=canAccess.has(d.subscriptionState)&&effectiveUntil>now;
  return {productId:item.productId,purchaseKey:digest(input.purchaseToken),effectiveUntil,active,test,needsAcknowledgement:active&&d.acknowledgementState==='ACKNOWLEDGEMENT_STATE_PENDING'};
}

async function call(path:string, method:'GET'|'POST') {
  let response:Response;
  try {
    const key=credential.parse(JSON.parse(process.env.GOOGLE_IAP_SERVICE_ACCOUNT_JSON ?? ''));
    const jwt=new JWT({email:key.client_email,key:key.private_key,scopes:['https://www.googleapis.com/auth/androidpublisher']});
    const {access_token}=await jwt.authorize();
    if(!access_token) throw Error();
    response=await fetch(publisher+path,{method,redirect:'error',signal:AbortSignal.timeout(8_000),headers:{Authorization:'Bearer '+access_token, ...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:'{}'}:{})});
  } catch { throw unavailable(); }
  if(!response.ok) {
    if(method==='GET' && [400,404,410].includes(response.status)) throw denied();
    throw unavailable();
  }
  return response;
}
export async function verifyGoogleSubscription(input:{purchaseToken:string;ownerId:string;test:boolean}) {
  if(!token.safeParse(input.purchaseToken).success) throw denied();
  const response=await call('/subscriptionsv2/tokens/'+encodeURIComponent(input.purchaseToken),'GET');
  let raw:unknown;
  try { raw=await response.json(); } catch { throw unavailable(); }
  return parseGoogleSubscription(raw,input);
}
export async function acknowledgeGoogleSubscription({purchaseToken,productId}:{purchaseToken:string;productId:string}):Promise<void> {
  if(!token.safeParse(purchaseToken).success || !product.safeParse(productId).success) throw denied();
  await call('/subscriptions/'+encodeURIComponent(productId)+'/tokens/'+encodeURIComponent(purchaseToken)+':acknowledge','POST');
}
