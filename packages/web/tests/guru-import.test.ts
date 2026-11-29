import { expect, test } from "bun:test";
import { parseGuruDraft } from "../src/web/lib/guru-import";
test("accepts only bounded unverified draft packages", () => {
  const good = { draft: "Minor scuff, verify in person.", verification: ["Check location"], requiresClerkApproval: true };
  expect(parseGuruDraft(JSON.stringify(good))).toEqual(good);
  expect(parseGuruDraft(JSON.stringify({ ...good, requiresClerkApproval: false }))).toBeNull();
  expect(parseGuruDraft(JSON.stringify({ ...good, draft: "x".repeat(4001) }))).toBeNull();
  expect(parseGuruDraft(JSON.stringify({ ...good, verification: [42] }))).toBeNull();
  expect(parseGuruDraft("not json")).toBeNull();
});
