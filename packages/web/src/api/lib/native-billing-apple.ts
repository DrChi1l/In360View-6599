import { X509Certificate } from "node:crypto";
import { AppStoreServerAPIClient, Environment, SignedDataVerifier, Status, Type } from "@apple/app-store-server-library";

const bundleId = "uk.co.in360view.app";
const problem = () => new Error("Unable to verify this App Store subscription.");
const transactionIdPattern = /^\d{1,32}$/;

export function appleEntitlementWindow(input: { status: number; expiresDate: number; revocationDate?: number; gracePeriodExpiresDate?: number; upgraded?: boolean; now: number }) {
  const valid = !input.upgraded && input.revocationDate === undefined;
  const grace = input.status === Status.BILLING_GRACE_PERIOD && Number.isSafeInteger(input.gracePeriodExpiresDate) ? input.gracePeriodExpiresDate! : 0;
  const effective = input.status===Status.BILLING_GRACE_PERIOD ? grace : input.expiresDate;
  const active = valid && (input.status === Status.ACTIVE || (input.status === Status.BILLING_GRACE_PERIOD && grace >= input.expiresDate)) && effective > input.now;
  return { active, effectiveUntil: new Date(active ? effective : Math.min(input.expiresDate, input.now)) };
}

export async function verifyAppleSubscription(input: { transactionId: string; ownerId: string; test: boolean }) {
  const key = process.env.APPLE_IAP_PRIVATE_KEY;
  const keyId = process.env.APPLE_IAP_KEY_ID;
  const issuer = process.env.APPLE_IAP_ISSUER_ID;
  const root = process.env.APPLE_IAP_ROOT_CA_BASE64;
  const appId = Number(process.env.APPLE_IAP_APP_ID);
  if (!key || !keyId || !issuer || !root || (!input.test && (!Number.isSafeInteger(appId) || appId <= 0))) throw new Error("App Store verification is not configured.");
  if (!transactionIdPattern.test(input.transactionId)) throw problem();
  const environment = input.test ? Environment.SANDBOX : Environment.PRODUCTION;
  try {
    const ca = new X509Certificate(Buffer.from(root, "base64")).raw;
    const api = new AppStoreServerAPIClient(key.replace(/\\n/g,"\n"), keyId, issuer, bundleId, environment);
    const verifier = new SignedDataVerifier([ca], true, environment, bundleId, input.test ? undefined : appId);
    const owner = input.ownerId.toLowerCase();
    const verifyTransaction = async (signed?: string) => {
      if (!signed) throw problem();
      const tx = await verifier.verifyAndDecodeTransaction(signed);
      if (tx.bundleId !== bundleId || tx.environment !== environment || tx.type !== Type.AUTO_RENEWABLE_SUBSCRIPTION || tx.appAccountToken?.toLowerCase() !== owner || !tx.originalTransactionId || !transactionIdPattern.test(tx.originalTransactionId) || !tx.productId) throw problem();
      return tx;
    };
    const submitted = await api.getTransactionInfo(input.transactionId);
    const proof = await verifyTransaction(submitted.signedTransactionInfo);
    if (proof.transactionId !== input.transactionId || !proof.originalTransactionId) throw problem();
    const original = proof.originalTransactionId;
    const latest = await api.getAllSubscriptionStatuses(original);
    if (latest.bundleId !== bundleId || latest.environment !== environment || (!input.test && latest.appAppleId !== appId)) throw problem();
    const matches = latest.data?.flatMap(group => group.lastTransactions ?? []).filter(row => row.originalTransactionId === original);
    if (!matches || matches.length !== 1) throw problem();
    const row = matches[0]!;
    const tx = await verifyTransaction(row.signedTransactionInfo);
    if (!tx.productId || tx.originalTransactionId !== original || !tx.expiresDate || !Number.isSafeInteger(tx.expiresDate) || tx.expiresDate < 0 || row.status === undefined || ![Status.ACTIVE, Status.EXPIRED, Status.BILLING_RETRY, Status.BILLING_GRACE_PERIOD, Status.REVOKED].includes(row.status)) throw problem();
    const renewal = row.signedRenewalInfo ? await verifier.verifyAndDecodeRenewalInfo(row.signedRenewalInfo) : undefined;
    if (renewal && (renewal.originalTransactionId !== original || renewal.environment !== environment || renewal.productId !== tx.productId || (renewal.appAccountToken && renewal.appAccountToken.toLowerCase() !== owner))) throw problem();
    const window = appleEntitlementWindow({status: row.status, expiresDate: tx.expiresDate, revocationDate: tx.revocationDate, gracePeriodExpiresDate: renewal?.gracePeriodExpiresDate, upgraded: tx.isUpgraded, now: Date.now()});
    return { productId: tx.productId, purchaseKey: original, ...window, test: input.test };
  } catch {
    throw problem();
  }
}
