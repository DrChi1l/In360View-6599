import { expect, test } from "bun:test";
import { guruDecision } from "../src/web/lib/guru-suggestion";

const asked = { basis: "a", notes: "graffiti inside" };

test("a clean answer is applied", () => {
  expect(guruDecision(asked, "a", { text: "New text.", warnings: [] })).toEqual({ kind: "apply", text: "New text." });
});

test("any warning means the clerk decides", () => {
  expect(guruDecision(asked, "a", { text: "Invented.", warnings: ["added words"] })).toEqual({ kind: "ask", text: "Invented.", warnings: ["added words"] });
});

test("a warning with the original text offers nothing to apply", () => {
  expect(guruDecision(asked, "a", { text: "graffiti inside", warnings: ["kept"] })).toEqual({ kind: "ask", text: null, warnings: ["kept"] });
});

test("an answer to old text is never applied", () => {
  expect(guruDecision(asked, "b", { text: "New text.", warnings: [] }).kind).toBe("notice");
});

test("nothing new is only a notice", () => {
  expect(guruDecision(asked, "a", { text: "", warnings: [] }).kind).toBe("notice");
  expect(guruDecision(asked, "a", { text: "graffiti inside", warnings: [] }).kind).toBe("notice");
});
