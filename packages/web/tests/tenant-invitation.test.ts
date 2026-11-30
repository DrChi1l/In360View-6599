import {test,expect} from "bun:test";
import {tenantInvitation} from "../src/api/lib/tenant-invitation";
test("email includes clickable button and complete plain-text backup",()=>{
 const url="https://in360view.co.uk/t/"+"A".repeat(43);
 const msg=tenantInvitation(url,"Test <address>");
 expect(msg.html).toContain('href="'+url+'"');
 expect(msg.html).toContain("Test &lt;address&gt;");
 expect(msg.text).toContain(url);
 expect(msg.html).toContain("Open report &amp; sign");
});
