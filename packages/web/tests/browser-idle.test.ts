import { expect, test } from "bun:test";
import { idlePhase } from "../src/web/lib/browser-idle";
test("warns during the final 30 seconds; expires at exactly five minutes", () => {
  const at = 43_000;
  expect(idlePhase(at, at + 269_999)).toEqual({ state: "active", next: 1 });
  expect(idlePhase(at, at + 270_000)).toEqual({ state: "warning", next: 30_000 });
  expect(idlePhase(at, at + 299_999)).toEqual({ state: "warning", next: 1 });
  expect(idlePhase(at, at + 300_000)).toEqual({ state: "expired", next: 0 });
  expect(idlePhase(at, at + 600_000)).toEqual({ state: "expired", next: 0 });
});

import { browserSessionId } from "../src/web/lib/browser-idle";

type FixtureSession = { access_token: string };
type FixtureEvent = { isTrusted?: boolean; key?: string; preventDefault?: () => void; stopImmediatePropagation?: () => void };

function fixtureSession(id: string) {
  return { access_token: "fixture." + btoa(JSON.stringify({ session_id: id })) + ".fixture" };
}
function target() {
  const handlers = new Map<string, (e?: FixtureEvent) => void>();
  return {
    addEventListener: (name: string, handler: (e?: FixtureEvent) => void) => handlers.set(name, handler),
    removeEventListener: (name: string) => handlers.delete(name),
    fire: (name: string, e?: FixtureEvent) => handlers.get(name)?.(e),
  };
}

function fixture() {
  const authStorageKey = "test-auth";
  const activityKey = "in360view:web-idle";
  const storage = () => {
    const data = new Map<string, string>();
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
      removeItem: (k: string) => data.delete(k),
    };
  };
  const localStorage = storage(), sessionStorage = storage();
  const states: unknown[] = [];
  let now = 1_000_000;
  let destination = "";
  let authCallback: (event: string, v: FixtureSession | null) => void = () => {};
  let complete: (v: object) => void = () => {};
  const signOutRequests: string[] = [];
  const window = Object.assign(target(), { location: { replace: (path: string) => { destination = path; } } });
  const document = Object.assign(target(), { visibilityState: "visible" });
  const location = { pathname: "/reports/fixture" };
  let timerCounter = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const setTimeoutFixture = (fn: () => void, delay: number) => {
    const id = ++timerCounter;
    timers.set(id, { at: now + delay, fn });
    return id;
  };
  async function settle() {
    for (let i=0;i<12;i++) await Promise.resolve();
  }
  async function auth(id: string | null, event = "SIGNED_IN") {
    const next = id === null ? null : fixtureSession(id);
    if (next) localStorage.setItem(authStorageKey, JSON.stringify(next));
    else localStorage.removeItem(authStorageKey);
    authCallback(event, next);
    await settle();
  }
  const useState = (initial: unknown) => {
    const i = states.length;
    states.push(typeof initial === "function" ? initial() : initial);
    return [states[i], (v: unknown) => { states[i] = v; }];
  };
  const useEffect = (init: () => unknown) => init();
  const supabase = { auth: {
    onAuthStateChange(fn: typeof authCallback) {
      authCallback = fn;
      return { data: { subscription: { unsubscribe() {} } } };
    },
    getSession: async () => ({ data: { session: null } }),
    signOut({ scope }: { scope: string }) {
      signOutRequests.push(scope);
      return new Promise<object>(resolve => { complete = resolve; });
    },
  } };

  // Exercise the actual browser effect in isolation without real credentials or
  // DOM/network dependencies. Remove only the JSX presentation and module wiring.
  const moduleSource = require("node:fs").readFileSync(
    new URL("../src/web/components/browser-idle-signout.tsx", import.meta.url), "utf8",
  ).replace(/^import .*\n/gm, "")
    .replace("export function BrowserIdleSignOut", "function BrowserIdleSignOut")
    .replace(/  if \(ending\) return <[\s\S]+$/, "}");
  const source = new Bun.Transpiler({ loader: "ts" }).transformSync(moduleSource);
  const globals = {
    useState, useEffect, authConfigured: true, supabase, browserAuthStorageKey: authStorageKey,
    browserSessionId, idlePhase, localStorage, sessionStorage, window, document, location,
    Date: { now: () => now }, setTimeout: setTimeoutFixture, clearTimeout: (id: number) => timers.delete(id),
  };
  new Function(...Object.keys(globals), source + "\nBrowserIdleSignOut();")(...Object.values(globals));
  return {
    auth, window, document, location, states, signOutRequests, localStorage, authStorageKey,
    destination: () => destination,
    complete: async (result: object) => { complete(result); await settle(); },
    advance(ms: number, runTimers = true) {
      now += ms;
      if (runTimers) {
        for (const [id, timer] of timers) {
          if (timer.at <= now) { timers.delete(id); timer.fn(); }
        }
      }
    },
    otherTabActivity(id: string) {
      localStorage.setItem(activityKey, JSON.stringify({ sessionId: id, at: now }));
      window.fire("storage", { key: activityKey });
    },
  };
}

test("idle expires without a workspace click and immediately covers the workspace while sign-out waits", async () => {
  const f = fixture();
  await f.auth("old-session");
  f.advance(270_000);
  expect(f.states[1]).toBe(true);
  f.advance(30_000);
  expect(f.states[2]).toBe(true);
  expect(f.signOutRequests).toEqual(["local"]);
  expect(f.destination()).toBe("");
  await f.complete({ error: null });
  expect(f.destination()).toBe("/sign-in");
});

test("delayed resume cannot count its first interaction after the actual deadline", async () => {
  const f = fixture();
  await f.auth("background-session");
  f.advance(300_001, false);
  let blocked = 0;
  f.window.fire("click", {
    isTrusted: true, preventDefault: () => { blocked++; }, stopImmediatePropagation: () => {},
  });
  expect(blocked).toBe(1);
  expect(f.signOutRequests).toEqual(["local"]);
});

test("cross-tab activity only renews its own session and a new login survives older async failure", async () => {
  const f = fixture();
  await f.auth("session-a");
  f.advance(270_000);
  f.otherTabActivity("another-session");
  expect(f.states[1]).toBe(true);
  f.otherTabActivity("session-a");
  expect(f.states[1]).toBe(false);
  f.advance(300_000);
  expect(f.signOutRequests).toEqual(["local"]);
  await f.auth("session-b");
  await f.complete({ error: { message: "offline" } });
  expect(f.destination()).toBe("");
  expect(f.states[2]).toBe(false);
  expect(f.localStorage.getItem(f.authStorageKey)).toContain(fixtureSession("session-b").access_token);
});

test("idle expiry does not navigate away from a guest tenant link", async () => {
  const f = fixture();
  f.location.pathname = "/t/fictional-token";
  await f.auth("session-a");
  f.advance(300_000);
  await f.complete({ error: null });
  expect(f.destination()).toBe("");
  expect(f.signOutRequests).toEqual(["local"]);
});
