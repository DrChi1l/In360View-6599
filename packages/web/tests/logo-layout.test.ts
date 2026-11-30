import { expect, test } from "bun:test";
import { circularLogoSize, COVER_LOGO_DIAMETER, FOOTER_LOGO_DIAMETER } from "../src/api/lib/logo-layout";
test("cover circle is five times the previous 38pt logo height",()=>{
 expect(COVER_LOGO_DIAMETER).toBe(38*5);
 expect(FOOTER_LOGO_DIAMETER).toBeLessThan(COVER_LOGO_DIAMETER);
});
test("wide, tall and square logos fit without cropping or stretching",()=>{
 for (const [w,h] of [[640,100],[100,640],[640,640],[1,1]]) {
  const size=circularLogoSize(w,h,COVER_LOGO_DIAMETER);
  expect(Math.hypot(size.width,size.height)).toBeLessThan(COVER_LOGO_DIAMETER);
  expect(size.width/size.height).toBeCloseTo(w/h);
 }
});
