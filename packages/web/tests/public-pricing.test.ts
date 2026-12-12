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

import {suggestedJobRate} from "../src/api/lib/pricing";
test("inventory-only rates and invoice suggestions share the approved tariff",()=>{for(const [area,small,big] of [["ealing",115,180],["bucks",85,130],["berks",105,150]] as const){expect(estimateQuote({area,bedrooms:4,service:"inventory_only"})).toBe(small);expect(estimateQuote({area,bedrooms:5,service:"inventory_only"})).toBe(big);}expect(suggestedJobRate({city:"Greenford",bedrooms:5},"inventory_only").rate).toBe(180);expect(suggestedJobRate({city:"High Wycombe",bedrooms:2},"inventory_only").rate).toBe(85);expect(suggestedJobRate({city:"Slough",bedrooms:5},"inventory_only").rate).toBe(150);expect(suggestedJobRate({city:"Unknown",bedrooms:2},"inventory_only").rate).toBeNull();expect(suggestedJobRate({city:"Ealing",bedrooms:6},"inventory_only").rate).toBeNull();expect(suggestedJobRate({city:"Ealing",bedrooms:2},"mid_term").rate).toBe(50);});
test("postcode rates without spaces",()=>{expect(suggestedJobRate({postcode:"HP111BU",bedrooms:4},"inventory_only").rate).toBe(85);expect(suggestedJobRate({postcode:"UB6 9AA",bedrooms:5},"inventory_only").rate).toBe(180);});

import {estimateSpainQuote} from "../src/web/lib/public-pricing";
test("Spain pricing stays separate from UK pricing and preserves booking country",()=>{expect(estimateSpainQuote({area:"sagunto",bedrooms:2,service:"check_in"})).toBe(75);expect(estimateSpainQuote({area:"pucol",bedrooms:4,service:"check_out"})).toBe(90);expect(estimateSpainQuote({area:"massamagrell",bedrooms:5,service:"check_in"})).toBe(135);expect(estimateSpainQuote({area:"sagunto",bedrooms:1,service:"mid_term"})).toBe(30);expect(estimateSpainQuote({area:"sagunto",bedrooms:1,service:"inventory_only"})).toBeNull();expect(bookingHref({area:"ealing",country:"ES",bedrooms:2,service:"check_in"})).toContain("quoteCountry=ES");});

import { publicUkPriceBand } from "../src/web/lib/public-market";
test("UK guide prices use the approved tariff without choosing a default area",()=>{
 expect(publicUkPriceBand("check_in",2)).toBe("£90–£125");
 expect(publicUkPriceBand("inventory_only",5)).toBe("£130–£180");
 expect(publicUkPriceBand("check_out",4)).toBe("£80–£100");
 expect(publicUkPriceBand("mid_term",3)).toBe("£50");
 expect(publicUkPriceBand("check_in",6)).toBe("On enquiry");
});
