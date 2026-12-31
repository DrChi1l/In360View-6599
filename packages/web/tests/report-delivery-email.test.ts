import {expect,test} from "bun:test";
import {reportDeliveryEmail} from "../src/api/lib/report-delivery-email";

test("no-response report has branded status and explicit absence of tenant agreement",()=>{
 const result=reportDeliveryEmail({type:"check_in",address:"Example Road",reference:"CI-EXAMPLE",status:"no_response"});
 for(const value of ["Inventory & Check-In","Example Road","CI-EXAMPLE","Finalised following expiry of the tenant review period","seven-day tenant review period has expired without a signed response","inventory clerk’s record of the inspection","No tenant signature has been recorded","In360View Team","in360view@outlook.com","07990 060618","Nextdoor"]) {
  expect(result.text).toContain(value);
 }
 expect(result.html).toContain("https://www.in360view.co.uk/images/logo-wordmark.png");
 expect(result.html).not.toContain("Final signed report");
});
test("preserve distinct signed, clerk-copy and completed outcomes",()=>{
 for(const [status,title,type] of [["signed","Final signed report","check_out"],["clerk_copy","Clerk-signed copy","check_in"],["completed","Completed inspection report","mid_term"]] as const){
  const r=reportDeliveryEmail({type,address:"Example Road",status});
  expect(r.text).toContain(title);
  expect(r.text).not.toContain("review period has expired");
 }
});
test("custom wording and dynamic property metadata are escaped in HTML and maintained in text",()=>{
 const r=reportDeliveryEmail({type:"inventory_only",address:"<b>Example</b>",reference:"A&1",status:"signed",message:"<script>alert(1)</script>\nThanks"});
 expect(r.html).toContain("&lt;b&gt;Example&lt;/b&gt;");
 expect(r.html).toContain("A&amp;1");
 expect(r.html).toContain("&lt;script&gt;");
 expect(r.html).not.toContain("<script>");
 expect(r.text).toContain("<script>alert(1)</script>\nThanks");
});
