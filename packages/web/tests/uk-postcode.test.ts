import {describe,expect,test} from "bun:test";
import {ukPostcode} from "../src/api/lib/uk-postcode";
import {checkUkPostcode} from "../src/api/lib/uk-postcode-check";

describe("UK postcode check",()=>{
 test("normalises complete UK codes without treating foreign or partial codes as UK",()=>{
  for(const [input,output] of [["sw1a2aa","SW1A 2AA"],[" bt1  5gs ","BT1 5GS"],["GIR0AA","GIR 0AA"],["hp111ab","HP11 1AB"]])expect(ukPostcode(input!)).toBe(output!);
  for(const input of ["SW1A","SW1A 2","28013","100001","IM1 1AA","JE2 3AA","GY1 1AA","SW1A 2AA/"])expect(ukPostcode(input)).toBeNull();
 });
 test("only sends the normalised postcode and caches a confirmed result",async()=>{
  let calls=0;
  const request=(async(url:string, options:RequestInit)=>{
   calls++;
   expect(url).toBe("https://api.postcodes.io/postcodes/SW1A2AA");
   expect(options.redirect).toBe("error");
   return Response.json({status:200,result:{postcode:"SW1A 2AA",admin_district:"Westminster"}});
  }) as typeof fetch;
  expect(await checkUkPostcode("sw1a2aa",request)).toBe("recognised");
  expect(await checkUkPostcode("SW1A 2AA",request)).toBe("recognised");
  expect(calls).toBe(1);
 });
 test("does not send incomplete or non-UK entries",async()=>{
  let calls=0;
  const request=(async()=>{calls++;throw Error("Unexpected request");}) as typeof fetch;
  expect(await checkUkPostcode("SW1A",request)).toBe("not_found");
  expect(await checkUkPostcode("JE2 3AA",request)).toBe("not_found");
  expect(calls).toBe(0);
 });
 test("distinguishes an unknown postcode from a provider failure",async()=>{
  const unknown=(async()=>Response.json({status:404,error:"Postcode not found"},{status:404})) as typeof fetch;
  const rateLimited=(async()=>new Response("",{status:429})) as typeof fetch;
  const network=(async()=>{throw Error("Network unavailable");}) as typeof fetch;
  const wrong=(async()=>Response.json({status:200,result:{postcode:"BR8 7RE"}})) as typeof fetch;
  const invalid=(async()=>new Response("<html>Offline</html>",{status:404})) as typeof fetch;
  expect(await checkUkPostcode("HP11 1AB",unknown)).toBe("not_found");
  for(const request of [rateLimited,network,wrong,invalid])expect(await checkUkPostcode("BT1 5GS",request)).toBe("unavailable");
 });
});
