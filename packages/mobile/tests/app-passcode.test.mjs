import {test} from "node:test";
import assert from "node:assert/strict";
import {passcodeError} from "../lib/app-passcode.ts";
test("passcodes are six ASCII digits and confirmed at enrollment; obvious choices rejected",()=>{
 assert.ok(passcodeError("12"));assert.ok(passcodeError("abcdef"));assert.ok(passcodeError("１２３４５６"));assert.ok(passcodeError("123456","123456"));assert.ok(passcodeError("000000","000000"));assert.ok(passcodeError("736195","736196"));assert.equal(passcodeError("736195","736195"),undefined);
 assert.equal(passcodeError("736195"),undefined);
});
