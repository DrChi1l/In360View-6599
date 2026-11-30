import { test } from "node:test";
import assert from "node:assert/strict";
import { guidanceFor } from "./knowledge.mjs";
test("returns category-specific guidance, not asserted observations",()=>{
 assert.match(guidanceFor("Oven not tested"),/functional tests/);
 assert.match(guidanceFor("Bathroom tap"),/do not diagnose leaks/);
 assert.equal(guidanceFor("Unknown item"),"");
});
