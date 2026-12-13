import {describe,expect,test} from "bun:test";
import {guruPcConfig,guruPcOwner,guruPcWorkerDigest,newGuruPcPairingCode} from "../src/api/lib/guru-pc-auth";
const owner="f30d8f32-6071-4c12-aef1-5e6ffc2ad515";
const complete={IN360VIEW_GURU_PC_PILOT:"true",IN360VIEW_GURU_PC_OWNER_ID:owner};
describe("private PC pairing",()=>{
 test("fails closed without the explicit flag and exact owner",()=>{
  expect(guruPcConfig({})).toBeNull();
  expect(guruPcConfig({...complete,IN360VIEW_GURU_PC_PILOT:"false"})).toBeNull();
  expect(guruPcConfig({...complete,IN360VIEW_GURU_PC_OWNER_ID:"not-uuid"})).toBeNull();
  expect(guruPcOwner(guruPcConfig(complete),owner)).toBe(true);
  expect(guruPcOwner(guruPcConfig(complete),"d9503f01-df54-4757-8d02-0b7216db7bf3")).toBe(false);
 });
 test("generates short lived credentials whose hashes do not expose their values",()=>{
  const a=newGuruPcPairingCode(),b=newGuruPcPairingCode(),h=guruPcWorkerDigest("Bearer "+a);
  expect(a.length).toBe(64);
  expect(a===b).toBe(false);
  expect(h?.length).toBe(64);
  expect(h===a).toBe(false);
  expect(h===guruPcWorkerDigest("Bearer "+a)).toBe(true);
  expect(h===guruPcWorkerDigest("Bearer "+b)).toBe(false);
  expect(guruPcWorkerDigest(a)).toBeNull();
  expect(guruPcWorkerDigest("Bearer "+a+"\n")).toBeNull();
 });
});
