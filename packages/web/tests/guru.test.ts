import { expect, test } from "bun:test";
import { guruNote, appendGuruNote, tidyGuruNote, reviewGuruReport, observationsForItem, compareGuruRatings, guruComparisonNote } from "../src/web/lib/guru";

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

test("item suggestions use relevant categories without automatically selecting defects", () => {
  expect(observationsForItem("Oven & hob")).toContain("Grease deposits");
  expect(observationsForItem("Bathroom sink")).toContain("Limescale deposits");
  expect(observationsForItem("Walls")).toContain("Picture hook holes");
  expect(observationsForItem("Walls")).not.toContain("Grease deposits");
  expect(guruNote(null, null, [])).toBe("");
  expect(guruNote(null, null, ["Grease deposits"])).toBe("Observed: grease deposits.");
});
test("comparison reports only differences between valid recorded ratings", () => {
  const diff = compareGuruRatings({ condition: "good", cleanliness: "clean" }, { condition: "fair", cleanliness: "clean" });
  expect(diff).toEqual([{ label: "Condition", before: "Good", after: "Fair" }]);
  expect(guruComparisonNote(diff)).toBe("Condition recorded as good at check-in and fair at check-out.");
  expect(compareGuruRatings({ condition: "na", cleanliness: null }, { condition: "poor", cleanliness: "poor" })).toEqual([]);
  expect(compareGuruRatings({ condition: "constructor", cleanliness: "clean" }, { condition: "poor", cleanliness: "clean" })).toEqual([]);
});
