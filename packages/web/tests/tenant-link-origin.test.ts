import {expect,test} from "bun:test";
import {tenantInvitationUrl,tenantLinkUrl} from "../src/api/lib/links";
test("preview invitation stays on the preview and rejects unrelated origins",()=>{
 const token="A".repeat(43);
 const preview="https://in360view-git-guru-beta-foundation-patrikzs-projects.vercel.app";
 expect(tenantInvitationUrl(token,preview)).toBe(preview+"/t/"+token);
 expect(tenantInvitationUrl(token,"https://unrelated.example")).toBe(tenantLinkUrl(token));
});
