/**
 * Absolute, permanent links into the app. Used where a URL has to survive
 * outside the browser session — inside a downloaded PDF, in an email — so a
 * short-lived presigned storage URL will not do.
 */

function siteBase() {
  const base = process.env.WEBSITE_URL ?? "";
  return base.replace(/\/+$/, "");
}

/**
 * Opens the full-resolution photograph in the browser. The route redirects to
 * a freshly presigned storage URL on every request, so the link keeps working
 * however long after the PDF was produced it is clicked.
 */
export function photoOpenUrl(photoId: string): string | null {
  const base = siteBase();
  return base ? `${base}/api/photos/${photoId}/open` : null;
}

/**
 * The private page a tenant opens to review and sign. Uses WEBSITE_URL so the link always
 * points at the deployment that actually serves it (a hardcoded domain that is not
 * published yet gives the tenant a dead link).
 */
export function tenantLinkUrl(token: string): string {
  return `${siteBase() || "https://in360view.co.uk"}/t/${token}`;
}

// Only first-party origins are accepted; never email arbitrary caller-supplied destinations.
export function tenantInvitationUrl(token:string, origin?:string) {
 const allowed = new Set(["https://www.in360view.co.uk","https://in360view.co.uk","https://in360view-git-guru-beta-foundation-patrikzs-projects.vercel.app"]);
 if(process.env.VERCEL_BRANCH_URL)allowed.add("https://"+process.env.VERCEL_BRANCH_URL);
 if(process.env.VERCEL_URL)allowed.add("https://"+process.env.VERCEL_URL);
 if(origin && allowed.has(origin))return origin+"/t/"+token;
 return tenantLinkUrl(token);
}
