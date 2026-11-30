import { expect,test } from "bun:test";
import { estimateQuote,bookingHref } from "../src/web/lib/public-pricing";
test("published UK rates and bespoke sizes",()=>{
 expect(estimateQuote({area:"ealing",bedrooms:4,service:"check_in"})).toBe(125);
 expect(estimateQuote({area:"ealing",bedrooms:5,service:"check_out"})).toBe(170);
 expect(estimateQuote({area:"bucks",bedrooms:0,service:"check_out"})).toBe(80);
 expect(estimateQuote({area:"bucks",bedrooms:5,service:"check_in"})).toBe(140);
 expect(estimateQuote({area:"berks",bedrooms:4,service:"check_in"})).toBe(110);
 expect(estimateQuote({area:"berks",bedrooms:5,service:"check_out"})).toBe(140);
 expect(estimateQuote({area:"berks",bedrooms:3,service:"mid_term"})).toBe(50);
 expect(estimateQuote({area:"ealing",bedrooms:6,service:"check_in"})).toBeNull();
 expect(bookingHref({area:"bucks",bedrooms:5,service:"check_out"})).toContain("quoteService=check_out&quoteBeds=5");
});
