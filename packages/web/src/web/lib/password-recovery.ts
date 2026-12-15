import { createClient } from "@supabase/supabase-js";

const env = import.meta.env;
const storageKey = "in360view-password-recovery";
const verifierKey = storageKey + "-code-verifier";
const pendingKey = storageKey + "-requested-at";
const maxAge = 60 * 60 * 1000;

// Only the short-lived PKCE verifier may cross from request to callback. Recovery sessions
// remain in memory and never replace the normal workspace session or appear in another tab.
function recoveryClient() {
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) throw new Error("Recovery unavailable");
  const transient = new Map<string, string>();
  return createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      storageKey, flowType: "pkce", autoRefreshToken: false, persistSession: true, detectSessionInUrl: false,
      storage: {
        getItem: (key) => key === verifierKey ? localStorage.getItem(key) : transient.get(key) ?? null,
        setItem: (key, value) => { if (key === verifierKey) localStorage.setItem(key, value); else transient.set(key, value); },
        removeItem: (key) => { if (key === verifierKey) localStorage.removeItem(key); else transient.delete(key); },
      },
    },
  });
}

export async function requestPasswordReset(email: string) {
  const client = recoveryClient();
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: new URL("/reset-password", window.location.origin).href,
  });
  if (!error) localStorage.setItem(pendingKey, String(Date.now()));
  // Do not display a provider response that might reveal whether the email belongs to an account.
  if (error && (error.status === 429 || !error.status || error.status >= 500)) throw new Error("Recovery unavailable");
}

export async function openPasswordReset() {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  if (url.search || url.hash) window.history.replaceState(null, "", url.pathname);
  if (!code || url.searchParams.has("error") || url.searchParams.has("error_code")) return null;
  const requestedAt = Number(localStorage.getItem(pendingKey));
  if (!requestedAt || Date.now() < requestedAt || Date.now() - requestedAt > maxAge) {
    localStorage.removeItem(verifierKey);
    localStorage.removeItem(pendingKey);
    return null;
  }
  const client = recoveryClient();
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  localStorage.removeItem(pendingKey);
  if (error || data.redirectType !== "recovery" || !data.session) return null;
  return async (password: string) => {
    const { error } = await client.auth.updateUser({ password });
    if (error) {
      if (error.status === 401 || error.status === 403) return "This reset link has expired. Request a new one.";
      return "We couldn’t update your password. Try a different password or request a new link.";
    }
    // Revoke the short-lived recovery session, without using the workspace storage key.
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    return null;
  };
}

