export type SocialProvider = "google" | "apple";
export type SocialProviderAvailability = Readonly<Record<SocialProvider, boolean>>;
export const unavailableSocialProviders: SocialProviderAvailability = Object.freeze({google:false,apple:false});

/** Treat absent, malformed or disabled flags as unavailable. Only an actual
 * boolean true in the current Supabase settings response enables a provider. */
export function verifiedSocialProviders(settings: unknown): SocialProviderAvailability {
 if (!settings || typeof settings !== "object" || Array.isArray(settings)) return unavailableSocialProviders;
 const external = (settings as Record<string, unknown>).external;
 if (!external || typeof external !== "object" || Array.isArray(external)) return unavailableSocialProviders;
 const providers = external as Record<string, unknown>;
 return {google:providers.google===true,apple:providers.apple===true};
}

/** On iOS, don't offer Google alone: preserve the privacy-equivalent Apple
 * alternative expected by App Review 4.8. Android may use Google alone.
 * Do not enable any real Apple provider in production before completing and
 * verifying Apple account-deletion/token revocation obligations. */
export function socialProvidersForPlatform(verified:SocialProviderAvailability, platform:string):SocialProviderAvailability {
 if(platform!=="ios"&&platform!=="android")return unavailableSocialProviders;
 return {google:verified.google&&(platform!=="ios"||verified.apple),apple:verified.apple};
}

/** This optional settings lookup must never hold up the credential form.
 * Bound both the fetch and response decoding, even if a transport ignores
 * abort. Never expose request details or a provider button on failure. */
export async function loadSocialProviderAvailability(
 request: (signal:AbortSignal)=>Promise<Response>,
 timeoutMs=3500,
): Promise<SocialProviderAvailability> {
 const controller=new AbortController();
 let timer:ReturnType<typeof setTimeout>|undefined;
 try {
  const timeout=new Promise<SocialProviderAvailability>(resolve=>{
   timer=setTimeout(()=>{controller.abort();resolve(unavailableSocialProviders);},timeoutMs);
  });
  const result=(async()=>{
   try {
    const response=await request(controller.signal);
    if(!response.ok)return unavailableSocialProviders;
    return verifiedSocialProviders(await response.json());
   } catch {return unavailableSocialProviders;}
  })();
  return await Promise.race([result,timeout]);
 } finally {if(timer!==undefined)clearTimeout(timer);}
}
