import { expect, test } from "bun:test";
import { invented, meaningChanges } from "./guard";

const ok = (a: string, b: string) => {
  const r = meaningChanges(a, b);
  return r.lost.length + r.added.length === 0;
};

test("spelling and grammar fixes pass", () => {
  expect(ok("walls in fair cond w/ scuffmarks near door. generaly clean", "The walls are in fair condition with scuff marks near the door. Generally clean.")).toBe(true);
  expect(ok("The friidge are damaegd w/ a misssing handle", "The fridge is damaged with a missing handle.")).toBe(true);
});

test("invented or lost facts are caught", () => {
  expect(ok("The oven is in poor condition with a dent.", "The oven is in poor condition with a loose hinge.")).toBe(false);
  expect(ok("a small stain by the window", "some water damage by the window")).toBe(false);
  expect(ok("The alarm is not working.", "The alarm is working.")).toBe(false);
  expect(ok("The door is poor.", "The door is good.")).toBe(false);
  expect(ok("Walls are clean.", "Walls are clean with scuff marks.")).toBe(false);
});

test("a description may not add facts", () => {
  expect(invented("walls scuffs near door scuff mark", "The walls are in fair condition with scuff marks near the door.")).toEqual([]);
  expect(invented("oven dent", "The oven is in poor condition with a dent. It is dirty, with visible grease.")).toEqual(["grease"]);
});
