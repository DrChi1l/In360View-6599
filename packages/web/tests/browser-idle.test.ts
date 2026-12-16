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
