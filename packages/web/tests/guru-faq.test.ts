import { expect, test } from "bun:test";
import { findGuruFAQ } from "../src/web/lib/guru-faq";
test("recognises common price, booking and checkout questions", () => {
  expect(findGuruFAQ("How much is an inspection?", "en")).toEqual([1]);
  expect(findGuruFAQ("How do I track my booking?", "en")).toEqual([2,3]);
  expect(findGuruFAQ("What is a check-out?", "en")).toEqual([4]);
  expect(findGuruFAQ("¿Cuánto cuesta una inspección?", "es")).toEqual([1]);
});
test("unknown questions do not fabricate answers", () => {
  expect(findGuruFAQ("What is the capital of Mars?", "en")).toEqual([]);
  expect(findGuruFAQ(" ", "en")).toEqual([]);
});
