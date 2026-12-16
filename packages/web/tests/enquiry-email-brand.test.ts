import { expect, test } from "bun:test";
import { emailShell } from "../src/api/lib/email";

test("customer enquiry shell shows the branded PNG before the title", () => {
  const html = emailShell("Enquiry received", "<p>Example body</p>", "logo");
  expect(html).toContain('src="https://www.in360view.co.uk/images/logo-wordmark.png"');
  expect(html).toContain('alt="In360View"');
  expect(html.indexOf("<img ")).toBeLessThan(html.indexOf("<h1 "));
  expect(html).not.toContain("text-transform:uppercase");
  expect(html).toContain("<p>Example body</p>");
});

test("other email shells retain their text header by default", () => {
  const html = emailShell("Appointment confirmed", "<p>Example body</p>");
  expect(html).toContain("text-transform:uppercase");
  expect(html).not.toContain("<img ");
});
