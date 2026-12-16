import {describe,expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {Colors,statusColors,workspaceChrome} from "../constants/color-tokens";

function luminance(hex:string) {
 const rgb=hex.slice(1).match(/.{2}/g)!.map(value=>parseInt(value,16)/255)
  .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*rgb[0]!+.7152*rgb[1]!+.0722*rgb[2]!;
}
function ratio(a:string,b:string) {
 const pair=[luminance(a),luminance(b)].sort((x,y)=>y-x);
 return (pair[0]!+.05)/(pair[1]!+.05);
}
describe("mobile workspace chrome",()=>{
 for(const scheme of ["light","dark"] as const) {
  test(scheme+" uses the same readable header and tab palette",()=>{
   const chrome=workspaceChrome(scheme), c=Colors[scheme];
   expect(chrome.surface).toBe(c.card);
   expect(chrome.statusBar).toBe(scheme==="dark"?"light":"dark");
   expect(chrome.wordmark).toBe(scheme==="dark"?"light":"dark");
   expect(ratio(chrome.surface,chrome.label)).toBeGreaterThanOrEqual(4.5);
   expect(ratio(chrome.activeSurface,chrome.active)).toBeGreaterThanOrEqual(4.5);
   expect(ratio(c.primary,c.primaryForeground)).toBeGreaterThanOrEqual(4.5);
   // Dominant opaque foregrounds of the actual existing transparent wordmarks.
   expect(ratio(chrome.surface,chrome.wordmark==="light"?"#FFFFFF":"#12065C")).toBeGreaterThanOrEqual(4.5);
   for(const status of ["signed","completed","draft"]) {
    const colors=statusColors(scheme,status);
    expect(ratio(colors.bg,colors.fg)).toBeGreaterThanOrEqual(4.5);
   }
  });
 }
 test("safe area, header and status glyphs are bound to chrome instead of white",()=>{
  const screen=readFileSync(new URL("../components/mobile-ui.tsx",import.meta.url),"utf8");
  expect(screen).toContain("style={{flex:1,backgroundColor:chrome.surface}}");
  expect(screen).toContain("<StatusBar style={chrome.statusBar}/>");
  expect(screen).toContain("source={wordmarks[chrome.wordmark]}");
  expect(screen).toContain('logo-wordmark-light.png');
  const tabs=readFileSync(new URL("../app/(tabs)/_layout.tsx",import.meta.url),"utf8");
  expect(tabs).toContain("tabBarStyle:{backgroundColor:c.surface");
 });
});
