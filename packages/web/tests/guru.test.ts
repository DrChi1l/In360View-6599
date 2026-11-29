import { expect, test } from "bun:test";
import { guruNote, appendGuruNote } from "../src/web/lib/guru";

test("Guru does not invent observations or assessments", () => {
  expect(guruNote(null, "na", [])).toBe("");
  expect(guruNote("good", null, [])).toBe("Condition recorded as good.");
  expect(guruNote("invalid", "constructor", ["Invented defect"])).toBe("");
});
test("Guru uses only recorded selections", () => {
  expect(guruNote("fair", "generally_clean", ["Scuff marks", "Light scratches"])).toBe(
    "Condition recorded as fair. Cleanliness recorded as generally clean. Observed: light scratches; scuff marks."
  );
});
test("Guru preserves existing notes and avoids duplicate suggestions", () => {
  const original = "Photograph 1: marks near door.";
  const suggestion = guruNote("fair", null, []);
  const updated = appendGuruNote(original, suggestion);
  expect(updated).toBe(original + "\n" + suggestion);
  expect(appendGuruNote(updated, suggestion)).toBe(updated);
  expect(appendGuruNote(original, "")).toBe(original);
});
