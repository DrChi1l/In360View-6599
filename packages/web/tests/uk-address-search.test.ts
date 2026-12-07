import { expect, test } from "bun:test";
import { searchUkAddresses, ukAddressSuggestions } from "../src/api/lib/uk-address-search";

const house = (housenumber:string, postcode:string, countrycode="GB") => ({
  properties:{type:"house", housenumber, postcode, street:"Example Road", city:"Example Town", countrycode},
});
const street = {properties:{type:"street",name:"Example Road",city:"Example Town",countrycode:"GB",postcode:"HP11 1BU"}};

test("a postcode search requires a mapped building with an exact postcode", () => {
  expect(ukAddressSuggestions([street,house("12","HP11 1BU"),house("13","HP11 1BW"),house("15","HP11 1BU","FR"),
    {properties:{type:"other",name:"HP11 1BU",city:"Example Town",countrycode:"GB"}}], "hp111bu"))
    .toEqual([{kind:"building",line:"12 Example Road",city:"Example Town",postcode:"HP11 1BU"}]);
});

test("street suggestions cannot inherit a postcode and never claim an unmatched house number", () => {
  expect(ukAddressSuggestions([street,house("12","HP11 1BU"),house("12","HP11 1BU")],"13 Example Road"))
    .toEqual([{kind:"street",line:"Example Road",city:"Example Town",postcode:""}]);
  expect(ukAddressSuggestions([street,house("12","HP11 1BU")],"12 Example Road, HP11 1BU"))
    .toEqual([{kind:"building",line:"12 Example Road",city:"Example Town",postcode:"HP11 1BU"}]);
});

test("postcode centroids trigger a nearby search, but unrelated postcodes are excluded", async () => {
  const calls: string[] = [];
  const fetcher = (async (input:string) => {
    calls.push(input);
    const features = calls.length===1 ? [{properties:{name:"SW1A 2AA",countrycode:"GB"},geometry:{coordinates:[-0.7,51.6]}}] :
      [house("9","SW1A 2AA"),house("12","SW1A 2AB")];
    return Response.json({features});
  }) as typeof fetch;
  expect(await searchUkAddresses("SW1A 2AA",fetcher,()=>10_000)).toEqual({available:true,results:[
    {kind:"building",line:"9 Example Road",city:"Example Town",postcode:"SW1A 2AA"},
  ]});
  expect(calls).toHaveLength(2);
  expect(calls[1]).toContain("layer=house");
});

test("provider failure leaves the manual form available and suspends queries briefly", async () => {
  const fetcher = (async () => new Response("",{status:503})) as typeof fetch;
  expect(await searchUkAddresses("Example Road",fetcher,()=>30_000)).toEqual({available:false,results:[]});
  const noExtraCall = (async () => { throw Error("should not be called"); }) as typeof fetch;
  expect(await searchUkAddresses("Example Road",noExtraCall,()=>32_000)).toEqual({available:false,results:[]});
});

test("local postcode returns selectable streets without calling Photon or inventing numbers", async () => {
 const noExternal = (async () => { throw Error("unexpected external search"); }) as typeof fetch;
 const response = await searchUkAddresses("hp11 1bu",noExternal);
 expect(response.available).toBe(true);
 expect(response.results).toContainEqual({kind:"street",line:"London Road",postcode:"HP11 1BU",city:""});
 expect(response.results).toContainEqual({kind:"street",line:"Gordon Road",postcode:"HP11 1BU",city:""});
 expect(response.results.every(r => r.kind === "street" && r.postcode === "HP11 1BU")).toBe(true);
});

test("national street lookup loads only the exact postcode area and does not use neighbouring postcodes", async () => {
  const { gzipSync } = await import("node:zlib");
  const { streetsInArea } = await import("../src/api/lib/uk-linked-streets");
  const encode = (value: object) => gzipSync(JSON.stringify(value)).toString("base64");
  const cache = new Map();
  const shards = { EH: encode({ "EH1 1YZ": ["High Street"] }), CF: encode({ "CF10 3RB": ["King Edward VII Avenue"] }) };
  expect(streetsInArea("EH1 1YZ", shards, cache)).toEqual(["High Street"]);
  expect(streetsInArea("EH1 1YA", shards, cache)).toBeUndefined();
  expect(streetsInArea("BT1 5GS", shards, cache)).toBeUndefined();
  expect([...cache.keys()]).toEqual(["EH"]);
});
