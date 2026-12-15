import { expect, test } from "bun:test";
import { directTenantUploadWithFallback } from "../src/web/lib/tenant-photo-upload";

test("a direct upload success does not duplicate photo evidence", async () => {
  const result = await directTenantUploadWithFallback(async () => "direct", async () => { throw Error("unexpected duplicate"); });
  expect(result).toBe("direct");
});

test("transport errors during reservation or verification can use same-origin", async () => {
  for (const error of [new TypeError("network"), { code: "INTERNAL_SERVER_ERROR" }, { code: "TIMEOUT" }]) {
    expect(await directTenantUploadWithFallback(async () => { throw error; }, async () => "proxy")).toBe("proxy");
  }
  expect(await directTenantUploadWithFallback(async () => null, async () => "proxy")).toBe("proxy");
});

test("policy and invalid evidence errors are preserved, not retried via fallback", async () => {
  for (const code of ["CONFLICT", "TOO_MANY_REQUESTS", "FORBIDDEN", "NOT_FOUND", "BAD_REQUEST", "PAYLOAD_TOO_LARGE"]) {
    const failure = { code };
    await expect(directTenantUploadWithFallback(async () => { throw failure; }, async () => { throw Error("unexpected retry"); })).rejects.toEqual(failure);
  }
});
