import { test } from "node:test";
import assert from "node:assert/strict";
import { runGuru } from "./guru.mjs";
const reply = data => ({ ok: true, json: async () => ({ message: { content: JSON.stringify(data) } }) });
test("rewrite uses fixed loopback endpoint and requires approval", async () => {
  const result = await runGuru("rewrite", "2 mm scratch; appliance not tested", undefined, async (url, options) => {
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    assert.equal(options.redirect, "error");
    const body = JSON.parse(options.body);
    assert.equal(body.model, "qwen3-vl:4b");
    assert.equal(body.messages[1].images, undefined);
    assert.match(body.messages[1].content, /2 mm scratch/);
    return reply({ draft: "2 mm scratch; appliance not tested.", verification: [] });
  });
  assert.equal(result.requiresClerkApproval, true);
});
test("vision attaches only supplied image", async () => {
  const image = Buffer.from([255,216,255,0,1,2,3,4]);
  await runGuru("vision", "Worktop", image, async (_, options) => {
    assert.deepEqual(JSON.parse(options.body).messages[1].images, [image.toString("base64")]);
    return reply({ draft: "Possible surface mark.", verification: ["Confirm mark in person."] });
  });
});
test("invalid image and malformed model output fail closed", async () => {
  await assert.rejects(runGuru("vision", "Door", Buffer.alloc(10), async () => { throw Error("Unexpected request"); }), /JPEG/);
  await assert.rejects(runGuru("rewrite", "notes", undefined, async () => reply({ draft: "", verification: [] })), /Invalid model/);
});
