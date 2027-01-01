import {test} from "node:test";
import assert from "node:assert/strict";
import {roomyTabletSignIn} from "../lib/sign-in-layout.ts";
test("iPad portrait and landscape use roomy layout",()=>{assert.equal(roomyTabletSignIn(true,1032),true);assert.equal(roomyTabletSignIn(true,1376),true);});
test("iPhone, Android, web and narrow iPad split view keep existing layout",()=>{for(const w of [375,393,440,932,1024,1400])assert.equal(roomyTabletSignIn(false,w),false);assert.equal(roomyTabletSignIn(true,600),false);assert.equal(roomyTabletSignIn(true,699),false);assert.equal(roomyTabletSignIn(true,700),true);assert.equal(roomyTabletSignIn(true,NaN),false);});
