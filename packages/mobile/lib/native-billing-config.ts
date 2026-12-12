/** The sandbox uses its own Supabase issuer and project-owned web preview. Never fall back to live auth. */
const liveSupabase="https://gnlfrpxzggvxwlycjigh.supabase.co";
const preview=process.env.EXPO_PUBLIC_NATIVE_BILLING_SANDBOX_URL;
const auth=process.env.EXPO_PUBLIC_NATIVE_BILLING_SANDBOX_AUTH_URL;
const key=process.env.EXPO_PUBLIC_NATIVE_BILLING_SANDBOX_AUTH_KEY;
const ownPreview=preview&&preview.trim()===preview&&/^https:\/\/in360view-[a-z0-9-]+-patrikzs-projects\.vercel\.app\/?$/.test(preview);
const isolatedAuth=auth&&auth.trim()===auth&&auth!==liveSupabase&&/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(auth);
const publicKey=key&&key.trim()===key&&/^sb_publishable_[\w-]{10,}$/.test(key);
export const isBillingSandboxBuild=!!preview;
export const billingSandboxConfig=ownPreview&&isolatedAuth&&publicKey&&preview&&auth&&key
 ? {rpc:preview.replace(/\/$/,"")+"/api/rpc",auth,key}:null;
