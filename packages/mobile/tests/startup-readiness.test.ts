import {describe,expect,test} from "bun:test";
import {launchDestination,launchState} from "../lib/startup-readiness";

const base={navigation:true,language:true,icons:true,overdue:false,screen:undefined} as const;
describe("native app opening cover",()=>{
 test("a cold launch selects sign-in rather than waiting for the network",()=>{
  expect(launchDestination("/",false)).toBe("sign-in");
  expect(launchState({...base,destination:"sign-in",screen:"ready"})).toBe("ready");
 });
 test("a dashboard does not reveal while it still needs data, layout or its wordmark",()=>{
  const destination=launchDestination("/",true);
  expect(launchState({...base,destination})).toBe("loading");
  expect(launchState({...base,destination,screen:"ready"})).toBe("ready");
 });
 test.each(["navigation","language","icons"] as const)("settled content still waits for %s",(dependency:"navigation"|"language"|"icons")=>{
  expect(launchState({...base,destination:"sign-in",screen:"ready",[dependency]:false})).toBe("loading");
 });
 test("a failure or stalled request offers recovery without revealing an unfinished dashboard",()=>{
  expect(launchState({...base,destination:"dashboard",screen:"unavailable"})).toBe("recovery");
  expect(launchState({...base,destination:"dashboard",overdue:true})).toBe("recovery");
  expect(launchState({...base,destination:"dashboard",overdue:true,screen:"ready"})).toBe("ready");
 });
 test("offline recovery only opens after laying out its own unlock screen",()=>{
  expect(launchDestination("/offline",false)).toBe("offline");
  expect(launchState({...base,destination:"offline",overdue:false})).toBe("loading");
  expect(launchState({...base,destination:"offline",screen:"ready"})).toBe("ready");
 });
 test("deliberate deep links don't wait for an unrelated dashboard",()=>{
  expect(launchDestination("/auth/callback",false)).toBe("link");
  expect(launchState({...base,destination:"link"})).toBe("ready");
 });
});
