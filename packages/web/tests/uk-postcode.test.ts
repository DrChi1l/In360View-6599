import {describe,expect,test} from "bun:test";
import {ukPostcode} from "../src/api/lib/uk-postcode";
import {searchCodePoint} from "../src/api/lib/uk-postcode-check";

describe("UK postcode check",()=>{
 const index=Buffer.from(["B11AA","EH12NG","HP111AA","SW1A2AA","ZE10AA"].map(code=>code.padEnd(7," ")).sort().join(""),"ascii");
 test("normalises complete UK codes without treating foreign or partial codes as UK",()=>{
  for(const [input,output] of [["sw1a2aa","SW1A 2AA"],[" bt1  5gs ","BT1 5GS"],["GIR0AA","GIR 0AA"],["hp111ab","HP11 1AB"]])expect(ukPostcode(input!)).toBe(output!);
  for(const input of ["SW1A","SW1A 2","28013","100001","IM1 1AA","JE2 3AA","GY1 1AA","SW1A 2AA/"])expect(ukPostcode(input)).toBeNull();
 });
 test("recognises entries at both ends of the index and in the middle",()=>{
  for(const code of ["b1 1aa","EH1 2NG","HP111AA","SW1A 2AA","ZE10AA"])expect(searchCodePoint(code,index)).toBe("recognised");
 });
 test("distinguishes a missing code, unavailable data, and Northern Ireland format only",()=>{
  expect(searchCodePoint("HP99 1ZZ",index)).toBe("not_found");
  expect(searchCodePoint("SW1A 2AA",null)).toBe("unavailable");
  expect(searchCodePoint("BT1 5GS",index)).toBe("format_only");
  expect(searchCodePoint("SW1A",index)).toBe("not_found");
 });
});
