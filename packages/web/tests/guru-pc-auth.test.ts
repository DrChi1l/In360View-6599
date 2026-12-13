import {describe,expect,test} from "bun:test";
import {guruPcConfig,guruPcOwner,guruPcWorker} from "../src/api/lib/guru-pc-auth";
const owner="f30d8f32-6071-4c12-aef1-5e6ffc2ad515";
const secret="a".repeat(64);
const complete={IN360VIEW_GURU_PC_PILOT:"true",IN360VIEW_GURU_PC_OWNER_ID:owner,IN360VIEW_GURU_PC_SECRET:secret};
describe("private PC bridge gate",()=>{
 test("fails closed without explicit flag, valid owner, and strong key",()=>{
  expect(guruPcConfig({})).toBeNull();
  expect(guruPcConfig({...complete,IN360VIEW_GURU_PC_PILOT:"false"})).toBeNull();
  expect(guruPcConfig({...complete,IN360VIEW_GURU_PC_OWNER_ID:"not-uuid"})).toBeNull();
  expect(guruPcConfig({...complete,IN360VIEW_GURU_PC_SECRET:"demo"})).toBeNull();
 });
 test("limits access to one signed-in owner and exact worker token",()=>{
  const config=guruPcConfig(complete);
  expect(guruPcOwner(config,owner)).toBe(true);
  expect(guruPcOwner(config,"d9503f01-df54-4757-8d02-0b7216db7bf3")).toBe(false);
  expect(guruPcWorker(config,"Bearer "+secret)).toBe(true);
  expect(guruPcWorker(config,"Bearer "+"b".repeat(64))).toBe(false);
  expect(guruPcWorker(config,secret)).toBe(false);
  expect(guruPcWorker(null,"Bearer "+secret)).toBe(false);
 });
});
