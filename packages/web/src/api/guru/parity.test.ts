/** The TypeScript runtime must give the same answers as PyTorch. Skipped until a model is exported. */
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, fix, rate } from "./engine";
import { GuruModel } from "./model";

const dir = join(import.meta.dir, "../../../../../../guru/checkpoints");
const ready = existsSync(join(dir, "guru.bin")) && existsSync(join(dir, "parity.json"));

test.skipIf(!ready)("matches the PyTorch outputs", () => {
  const model = new GuruModel(new Uint8Array(readFileSync(join(dir, "guru.bin"))));
  const expected = JSON.parse(readFileSync(join(dir, "parity.json"), "utf8"));
  for (const [input, out] of expected.fix) expect(fix(model, input)).toEqual(out);
  for (const [input, out] of expected.rate) expect(rate(model, input)).toEqual(out);
  for (const [[item, condition, cleanliness, finish, notes], out] of expected.describe)
    expect(describe(model, { item, condition, cleanliness, finish, notes })).toEqual(out);
}, 120_000);
