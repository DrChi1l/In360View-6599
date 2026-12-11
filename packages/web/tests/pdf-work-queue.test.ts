import assert from "node:assert/strict";
import { test } from "node:test";
import { mapPdfWork, storedPdfSize } from "../src/api/lib/pdf-work-queue";

test("a delayed first image doesn't block later requests, while output stays in exhibit order", { timeout: 2_000 }, async () => {
  let resume: () => void = () => {};
  const held = new Promise<void>(resolve => { resume = resolve; });
  let reachedSix: () => void = () => {};
  const advanced = new Promise<void>(resolve => { reachedSix = resolve; });
  let count = 0, peak = 0;
  const rows = [0,1,2,3,4,5,6,7];
  const work = mapPdfWork(rows, 4, async row => {
    peak = Math.max(peak, ++count);
    if (row === 0) await held;
    if (row === 6) reachedSix();
    count--;
    return row === 3 ? null : "photo-" + row;
  });
  await advanced;
  resume();
  assert.deepEqual(await work, rows.map(row => row === 3 ? null : "photo-" + row));
  assert.ok(peak <= 4);
});

test("failed work stops scheduling, waits for in-flight work, and rejects", async () => {
  const started: number[] = [];
  await assert.rejects(mapPdfWork([0,1,2,3,4,5], 2, async row => {
    started.push(row);
    if (row === 0) throw Error("expected failure");
    await Promise.resolve();
    return row;
  }), /expected failure/);
  assert.deepEqual(started, [0,1]);
});

test("stored signed PDF uses object size, with the original read as fallback", async () => {
  let reads = 0;
  const read = async () => { reads++; return new Uint8Array([1,2,3,4]); };
  assert.equal(await storedPdfSize("final", {head: async () => 4_234_567, read}), 4_234_567);
  assert.equal(reads, 0);
  assert.equal(await storedPdfSize("final", {head:async () => {throw Error("unsupported");}, read}), 4);
  assert.equal(reads, 1);
  assert.equal(await storedPdfSize("missing", {head:async () => null, read:async () => null}), null);
});
