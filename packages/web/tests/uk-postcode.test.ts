import {describe,expect,test} from "bun:test";
import {ukPostcode} from "../src/api/lib/uk-postcode";
import {parseDirectoryPage} from "../src/api/lib/uk-address-directory";

describe("UK postcode address picker",()=>{
 test("normalises pasted codes without treating foreign or partial codes as UK",()=>{
  for(const [input,output] of [["sw1a2aa","SW1A 2AA"],[" bt1  5gs ","BT1 5GS"],["GIR0AA","GIR 0AA"],["hp111ab","HP11 1AB"]])expect(ukPostcode(input!)).toBe(output!);
  for(const input of ["SW1A","SW1A 2","28013","100001","IM1 1AA","JE2 3AA","GY1 1AA","SW1A 2AA/"])expect(ukPostcode(input)).toBeNull();
 });
 test("keeps flats distinct, sorts house numbers naturally and rejects wrong postcode",()=>{
  const row=(label:string,uprn:number,postcode="HP11 1AB")=>({label,postcode,uprn,post_town:"HIGH WYCOMBE"});
  const a=parseDirectoryPage({postcode:"HP111AB",count:5,total:6,results:[
   row("10 Example Road, High Wycombe, HP11 1AB",10),
   row("2 Example Road, High Wycombe, HP11 1AB",2),
   row("Flat 2, 4 Example Road, High Wycombe, HP11 1AB",42),
   row("Flat 3, 4 Example Road, High Wycombe, HP11 1AB",43),
   row("5 Wrong Road, London, SW1A 2AA",51,"SW1A 2AA"),
  ]},"HP11 1AB",0);
  expect(a.directory.map(r=>r.addressLine1)).toEqual(["2 Example Road","10 Example Road","Flat 2","Flat 3"]);
  expect(a.directory[2]?.addressLine2).toBe("4 Example Road");
  expect(a.directory[2]?.city).toBe("HIGH WYCOMBE");
  expect(a.more).toBe(true);
 });
 test("rejects a mismatched response and reports end of pagination",()=>{
  expect(()=>parseDirectoryPage({postcode:"SW1A2AA",count:0,total:0,results:[]},"HP11 1AB",0)).toThrow();
  expect(parseDirectoryPage({postcode:"HP111AB",count:0,total:0,results:[]},"HP11 1AB",200)).toEqual({directory:[],more:false});
 });
});
