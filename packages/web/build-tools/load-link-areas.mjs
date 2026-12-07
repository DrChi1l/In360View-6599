import { existsSync, readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";

export function loadLinkedAreas() {
  const dir = new URL("../address-data/gb-v1/", import.meta.url);
  if (!existsSync(dir)) return {}; // unchanged regional pilot until a snapshot is supplied
  const coverage = JSON.parse(readFileSync(new URL("coverage.json", dir), "utf8"));
  const files = readdirSync(dir).filter(name => /^[A-Z]{1,2}\.json$/.test(name)).sort();
  if (files.length !== coverage.areas || coverage.covered < coverage.currentGreatBritain * 0.7) {
    throw new Error("National street snapshot incomplete");
  }
  const data = {};
  let total = 0;
  for (const file of files) {
    const key = file.split(".")[0];
    const value = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
    const map = JSON.parse(gunzipSync(Buffer.from(value, "base64")));
    for (const [postcode, streets] of Object.entries(map)) {
      if (postcode.match(/^[A-Z]+/)?.[0] !== key || !Array.isArray(streets) ||
          !streets.length || streets.some(name => typeof name !== "string" || !name.trim())) {
        throw new Error("Invalid linked-street shard: " + file);
      }
      ++total;
    }
    data[key] = value;
  }
  if (total !== coverage.covered) throw new Error("National street count mismatch");
  console.info(`Linked-street snapshot: ${total}/${coverage.currentGreatBritain} GB postcodes in ${files.length} postcode areas`);
  return data;
}
