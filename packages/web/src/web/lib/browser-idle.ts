import type { Session } from "@supabase/supabase-js";

export const IDLE_LIMIT_MS = 5 * 60_000;
export const IDLE_WARNING_MS = 30_000;

export function browserSessionId(session: Session): string | null {
  try {
    const part = session.access_token.split(".")[1];
    const payload = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.session_id === "string" ? payload.session_id : null;
  } catch {
    return null;
  }
}

export function idlePhase(last: number, now: number) {
  const remaining = IDLE_LIMIT_MS - (now - last);
  if (remaining <= 0) return { state: "expired", next: 0 } as const;
  if (remaining <= IDLE_WARNING_MS) return { state: "warning", next: remaining } as const;
  return { state: "active", next: remaining - IDLE_WARNING_MS } as const;
}
