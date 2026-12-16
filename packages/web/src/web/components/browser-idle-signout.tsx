import { useEffect, useState } from "react";
import { authConfigured, supabase, browserAuthStorageKey } from "../lib/auth";
import { browserSessionId, idlePhase } from "../lib/browser-idle";
import type { Session } from "@supabase/supabase-js";

const ACTIVITY = "in360view:web-idle";
const NOTICE = "in360view:web-signed-out-idle";
function onWorkspace() {
  return /^\/(?:$|(?:properties|reports|clients|bookings|invoices|search|account|mid-term|guru-training|guru-management)(?:\/|$)|founding-50\/manage(?:\/|$)|tenancy-onboarding\/workspace(?:\/|$))/.test(location.pathname);
}
const EVENTS = ["pointerdown", "keydown", "input", "wheel", "touchstart", "click"] as const;

function read<T>(storage: Storage, key: string): T | null {
  try { return JSON.parse(storage.getItem(key) ?? "null") as T | null; } catch { return null; }
}
function write(storage: Storage, key: string, value: unknown) {
  try { storage.setItem(key, JSON.stringify(value)); } catch { /* Still track this tab. */ }
}

export function BrowserIdleSignOut() {
  const [notice, setNotice] = useState(() => read<boolean>(sessionStorage, NOTICE) === true);
  const [warning, setWarning] = useState(false);
  const [ending, setEnding] = useState(false);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!authConfigured) return;
    let sessionId: string | null = null;
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let expired = false;
    let disposed = false;

    function schedule() {
      clearTimeout(timer);
      if (!sessionId || expired) return;
      const now = Date.now();
      const shared = read<{ sessionId: string; at: number }>(localStorage, ACTIVITY);
      if (shared?.sessionId === sessionId && Number.isFinite(shared.at) && shared.at <= now) last = Math.max(shared.at, last);
      const phase = idlePhase(last, now);
      setWarning(phase.state === "warning");
      if (phase.state === "expired") {
        const locked = sessionId;
        expired = true;
        const workspace = onWorkspace();
        if (workspace) setEnding(true);
        write(sessionStorage, NOTICE, true);
        // Scope revocation to this browser session, not other devices.
        void (async () => {
          const storedAtStart = read<Session>(localStorage, browserAuthStorageKey);
          // A simultaneous login in this browser may already have replaced the expired session.
          // Do not start a logout if storage already associates the browser with someone else.
          if (storedAtStart && browserSessionId(storedAtStart) !== locked) {
            if (!disposed) adopt(storedAtStart);
            return;
          }
          let revoked = false;
          try {
            const result = await Promise.race([
              supabase.auth.signOut({ scope: "local" }),
              new Promise<null>(resolve => setTimeout(() => resolve(null), 2500)),
            ]);
            revoked = result !== null && !result.error;
          } catch { /* Offline: remove only this browser's expired stored session below. */ }
          if (!revoked) {
            const saved = read<Session>(localStorage, browserAuthStorageKey);
            if (saved && browserSessionId(saved) === locked) {
              try { localStorage.removeItem(browserAuthStorageKey); } catch {
                if (!disposed && sessionId === locked) setLocked(true);
                return; // Keep the workspace covered when this browser refuses to clear credentials.
              }
            }
          }
          if (!disposed && (sessionId === locked || sessionId === null)) {
            if (workspace || onWorkspace()) window.location.replace("/sign-in");
            else setNotice(true);
          }
        })();
        return;
      }
      timer = setTimeout(schedule, phase.next);
    }

    function activity(e: Event) {
      if (!e.isTrusted || document.visibilityState !== "visible" || !sessionId) return;
      // Check the old deadline first: the first click after an actual timeout cannot renew it.
      schedule();
      if (expired) { if (onWorkspace()) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
      last = Date.now();
      write(localStorage, ACTIVITY, { sessionId, at: last });
      schedule();
    }

    function sync(event: StorageEvent) {
      if (event.key === ACTIVITY || event.key === browserAuthStorageKey) schedule();
    }

    function adopt(session: Session | null) {
      const next = session ? browserSessionId(session) : null;
      if (sessionId === next) return; // Token renewals are not activity.
      sessionId = next;
      expired = false;
      clearTimeout(timer);
      setWarning(false);
      if (!next) return;
      setEnding(false);
      setLocked(false);
      setNotice(false);
      try { sessionStorage.removeItem(NOTICE); } catch { /* No writable storage. */ }
      const now = Date.now();
      const shared = read<{ sessionId: string; at: number }>(localStorage, ACTIVITY);
      last = shared?.sessionId === next && Number.isFinite(shared.at) && shared.at <= now ? shared.at : now;
      write(localStorage, ACTIVITY, { sessionId: next, at: last });
      schedule();
    }

    let authEvent = false;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      authEvent = true;
      // Supabase can hold an internal auth lock within this callback.
      queueMicrotask(() => { if (!disposed) adopt(session); });
    });
    void supabase.auth.getSession().then(({ data }) => {
      if (!disposed && !authEvent) adopt(data.session);
    }).catch(() => {});
    for (const type of EVENTS) window.addEventListener(type, activity, { capture: true });
    window.addEventListener("storage", sync);
    window.addEventListener("focus", schedule);
    window.addEventListener("pageshow", schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      disposed = true;
      clearTimeout(timer);
      data.subscription.unsubscribe();
      for (const type of EVENTS) window.removeEventListener(type, activity, true);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", schedule);
      window.removeEventListener("pageshow", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, []);

  if (ending) return <div role="alert" className="fixed inset-0 z-[9999] grid place-items-center bg-canvas p-6 text-ink-900"><p>{locked ? "The workspace is locked. This browser couldn’t clear your sign-in. Close all In360View tabs or clear this site’s browser data before leaving a shared device." : "Signing you out after five minutes of inactivity…"}</p></div>;
  if (!warning && !notice) return null;
  return <aside role="status" className="fixed inset-x-4 bottom-5 z-[9998] mx-auto flex max-w-xl items-center justify-between gap-4 rounded-xl bg-brand-900 px-4 py-3 text-sm text-white shadow-lg">
    <span>{warning ? "You’ll be signed out soon. Save any unfinished changes to keep them." : "You were signed out after five minutes of inactivity. Sign in to continue."}</span>
    {warning ? <button type="button" className="whitespace-nowrap font-bold underline">Stay signed in</button> :
      <button type="button" className="font-bold underline" onClick={() => { setNotice(false); try { sessionStorage.removeItem(NOTICE); } catch {} }}>Dismiss</button>}
  </aside>;
}
