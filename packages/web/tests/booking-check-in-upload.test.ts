import { expect, test } from "bun:test";
import { CHECK_IN_PDF_MAX_BYTES, checkInFileError } from "../src/shared/booking-check-in";
import { hasPdfEnvelope } from "../src/api/lib/booking-check-in-pdf";

test("accepts PDF file selection and bounds it to the private bucket's limit", () => {
  expect(checkInFileError({ name: "Inventory.PDF", size: CHECK_IN_PDF_MAX_BYTES, type: "" })).toBeNull();
  expect(checkInFileError({ name: "Inventory.pdf", size: CHECK_IN_PDF_MAX_BYTES + 1, type: "application/pdf" })).toContain("10 MB");
  expect(checkInFileError({ name: "Inventory.pdf", size: 20, type: "text/html" })).toContain("PDF");
  expect(checkInFileError({ name: "Inventory.html", size: 20, type: "application/pdf" })).toContain("PDF");
});

test("rejects truncated and obviously non-PDF uploads before attachment", () => {
  expect(hasPdfEnvelope(Buffer.from("%PDF-1.7\nexample\n%%EOF\n"))).toBe(true);
  expect(hasPdfEnvelope(Buffer.from("%PDF-1.7\nexample\n"))).toBe(false);
  expect(hasPdfEnvelope(Buffer.from("<!doctype html>hello\n%%EOF\n"))).toBe(false);
  expect(hasPdfEnvelope(Buffer.from("%PDF-1.7\n%%EOF\n<script>hello</script>"))).toBe(false);
});
