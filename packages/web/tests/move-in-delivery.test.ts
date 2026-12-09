import { expect, test } from "bun:test";
import { applyDeliveryEvent, checklistStatus, startDeliveryAttempt, type DeliveryOutcome } from "../src/web/lib/move-in-delivery";
const attempt = () => startDeliveryAttempt("attempt-1", "revision-1", ["tenant-a", "tenant-b"]);
const event = (recipient: string, outcome: DeliveryOutcome, revision = "revision-1", attemptId = "attempt-1") => ({ recipient, outcome, revision, attemptId });
test("upload and provider acceptance alone never tick the checklist", () => {
  expect(checklistStatus()).toBe("missing");
  expect(checklistStatus("revision-1")).toBe("ready");
  expect(checklistStatus("revision-1", attempt())).toBe("waiting");
});
test("all relevant recipients must be delivered for the same version", () => {
  const partial = applyDeliveryEvent(attempt(), event("tenant-a", "delivered"));
  expect(checklistStatus("revision-1", partial)).toBe("waiting");
  const done = applyDeliveryEvent(partial, event("tenant-b", "delivered"));
  expect(checklistStatus("revision-1", done)).toBe("delivered");
  expect(checklistStatus("revision-2", done)).toBe("ready");
});
test("failed, wrong-version, stale and unknown events never tick", () => {
  const a = attempt();
  expect(applyDeliveryEvent(a, event("unmatched", "delivered"))).toBe(a);
  expect(applyDeliveryEvent(a, event("tenant-a", "delivered", "revision-2"))).toBe(a);
  expect(applyDeliveryEvent(a, event("tenant-a", "delivered", "revision-1", "old-attempt"))).toBe(a);
  const failed = applyDeliveryEvent(a, event("tenant-b", "failed"));
  expect(checklistStatus("revision-1", failed)).toBe("failed");
  expect(applyDeliveryEvent(failed, event("tenant-b", "delivered"))).toBe(failed);
});
test("duplicate and out-of-order acceptance events cannot regress confirmed delivery", () => {
  const confirmed = applyDeliveryEvent(attempt(), event("tenant-a", "delivered"));
  expect(applyDeliveryEvent(confirmed, event("tenant-a", "pending"))).toBe(confirmed);
  expect(applyDeliveryEvent(confirmed, event("tenant-a", "delivered"))).toBe(confirmed);
  expect(checklistStatus("revision-1", applyDeliveryEvent(confirmed, event("tenant-a", "failed")))).toBe("failed");
});
test("attempts without recipients or with duplicate recipients are invalid", () => {
  expect(() => startDeliveryAttempt("a", "v", [])).toThrow();
  expect(() => startDeliveryAttempt("a", "v", ["a", "a"])).toThrow();
});
