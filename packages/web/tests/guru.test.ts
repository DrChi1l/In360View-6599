import { expect, test } from "bun:test";
import { guruNote, appendGuruNote, tidyGuruNote, reviewGuruReport } from "../src/web/lib/guru";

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

test("formatting preserves wording, measurements and punctuation", () => {
  expect(tidyGuruNote("  2 mm   scratch; NOT tested. \n  Serial ABC-123. ")).toBe("2 mm scratch; NOT tested.\nSerial ABC-123.");
});
test("review distinguishes missing ratings and evidence from N/A", () => {
  const items = [
    { id: "a", name: "Walls", condition: "damaged", cleanliness: null, notes: "", description: null, changeStatus: "damaged" },
    { id: "b", name: "Oven", condition: "na", cleanliness: null, notes: null, description: null },
  ];
  const result = reviewGuruReport({ reportType: "check_out", rooms: [{ id: "r", name: "Kitchen", completed: false, items }], photos: [{ itemId: "a" }] });
  expect(result.find(f => f.label.includes("cleanliness"))?.count).toBe(1);
  expect(result.some(f => f.label.includes("without linked item photos"))).toBe(false);
  expect(result.some(f => f.label.includes("Changed items"))).toBe(true);
  expect(result.some(f => f.label.includes("without condition"))).toBe(false);
});
test("review warns when no rooms or saved photos exist", () => {
  expect(reviewGuruReport({ reportType: "check_in", rooms: [], photos: [] })).toHaveLength(2);
});
