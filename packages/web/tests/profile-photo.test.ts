import assert from "node:assert/strict";
import { test } from "node:test";
import { GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { PNG } from "pngjs";
import { cleanProfilePhoto, profilePhotoKey, readProfilePhoto, removeProfilePhoto, writeProfilePhoto } from "../src/api/lib/profile-photo";
import { s3 } from "../src/api/lib/s3";

const sample = (color: number, side = 320) => {
  const png = new PNG({ width: side, height: side });
  png.data.fill(color);
  return PNG.sync.write(png).toString("base64");
};

test("normalises a square PNG and rejects unsupported, oversized and non-square input", () => {
  assert.equal(PNG.sync.read(cleanProfilePhoto(sample(171))).width, 320);
  assert.throws(() => cleanProfilePhoto(sample(4, 321)), /Choose another image/);
  assert.throws(() => cleanProfilePhoto("A".repeat(600001)), /Choose another image/);
  assert.throws(() => cleanProfilePhoto(Buffer.from("<svg></svg>").toString("base64")), /Choose another image/);
});

test("separate owners can save, replace and remove only the content at their own key", async t => {
  const stored = new Map<string, Uint8Array>();
  t.mock.method(s3, "send", async (command: GetObjectCommand | PutObjectCommand | DeleteObjectCommand) => {
    const key = command.input.Key!;
    if (command instanceof PutObjectCommand) { stored.set(key, command.input.Body as Uint8Array); return {}; }
    if (command instanceof DeleteObjectCommand) { stored.delete(key); return {}; }
    const bytes = stored.get(key);
    if (!bytes) throw Object.assign(new Error("Missing"), { name: "NoSuchKey" });
    return { Body: { transformToByteArray: async () => bytes } };
  });
  const a = "11111111-1111-4111-8111-111111111111", b = "22222222-2222-4222-8222-222222222222";
  assert.notEqual(profilePhotoKey(a), profilePhotoKey(b));
  assert.equal(await readProfilePhoto(a), null);
  const bPng = await writeProfilePhoto(b, sample(92));
  const aPhoto = await writeProfilePhoto(a, sample(17));
  assert.equal(await readProfilePhoto(a), aPhoto);
  assert.notEqual(await writeProfilePhoto(a, sample(119)), aPhoto);
  assert.equal(stored.size, 2);
  await removeProfilePhoto(a);
  assert.equal(await readProfilePhoto(a), null);
  assert.equal(await readProfilePhoto(b), bPng);
});
