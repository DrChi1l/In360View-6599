import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BRANDING_FIELD, parseBranding, type Branding } from "../../api/lib/checklist";
import { supabase } from "./auth";

/**
 * Report branding is kept in the person's own account details, with the logo in their
 * own storage folder. The inspector app reads and writes the same two places.
 */

const BUCKET = "inspection-media";
const KEY = ["report-branding"];

async function currentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Your report branding could not be loaded. Check your connection.");
  return data.user;
}

export function useBranding() {
  return useQuery({
    queryKey: KEY,
    staleTime: 60_000,
    queryFn: async () => {
      const user = await currentUser();
      const branding = parseBranding(user.user_metadata?.[BRANDING_FIELD]);
      let logoUrl: string | null = null;
      if (branding.logoKey) {
        const { data } = await supabase.storage.from(BUCKET).createSignedUrl(branding.logoKey, 3600);
        logoUrl = data?.signedUrl ?? null;
      }
      return { branding, logoUrl };
    },
  });
}

export function useSaveBranding() {
  const queryClient = useQueryClient();
  return useMutation({
    /** A `logo` (PNG) replaces the current one; leave `logoKey` null to remove it. */
    mutationFn: async ({ branding, logo }: { branding: Branding; logo: Blob | null }) => {
      const user = await currentUser();
      const previous = parseBranding(user.user_metadata?.[BRANDING_FIELD]).logoKey;
      const next: Branding = {
        ...branding,
        companyName: branding.companyName.trim(),
        heading: branding.heading.trim(),
        footer: branding.footer.trim(),
      };
      if (logo) {
        const key = `${user.id}/branding/logo_${Date.now()}.png`;
        const { error } = await supabase.storage.from(BUCKET).upload(key, logo, { contentType: "image/png" });
        if (error) throw new Error("The logo could not be uploaded. Please try again.");
        next.logoKey = key;
      }
      const { error } = await supabase.auth.updateUser({ data: { [BRANDING_FIELD]: next } });
      if (error) throw new Error("Your branding could not be saved. Please try again.");
      // Tidying the old file must never fail the save.
      if (previous && previous !== next.logoKey) await supabase.storage.from(BUCKET).remove([previous]);
      return next;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
