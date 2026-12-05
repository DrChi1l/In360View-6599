import assert from "node:assert/strict";
import { test } from "node:test";
import { desktopLinkFromArgv, parseDesktopLink, parseExternalUrl } from "../electron/link-urls.ts";

test("accepts project-owned desktop URLs and preserves callback query data", () => {
  const link = "in360view-desktop://auth/callback?code=test";
  assert.equal(parseDesktopLink(link), link);
  assert.equal(desktopLinkFromArgv(["app", "--example", link]), link);
});

test("does not accept unrelated, malformed or credentialed desktop links", () => {
  for (const link of [
    "in360view://auth/callback?code=test",
    "https://www.in360view.co.uk/",
    "file:///tmp/x",
    "in360view-desktop:/wrong",
    "in360view-desktop://",
    "in360view-desktop://name:secret@example/path",
  ]) assert.equal(parseDesktopLink(link), undefined);
});

test("opens only validated HTTP(S) URLs in the normal browser", () => {
  assert.equal(parseExternalUrl("https://www.in360view.co.uk/privacy"), "https://www.in360view.co.uk/privacy");
  for (const link of ["file:///tmp/x", "javascript:alert()", "malformed", "https://user:secret@example.org", null]) {
    assert.equal(parseExternalUrl(link), undefined);
  }
});
