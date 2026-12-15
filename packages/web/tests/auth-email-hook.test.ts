import { expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { authEmailMessages, validAuthEmailSignature } from "../src/api/routes/auth-email-hook";

const bytes=Buffer.alloc(32,17), secret="v1,whsec_"+bytes.toString("base64");
const now=1700000000, body=JSON.stringify({message:"example"}), id="msg_fixture_001";
const signature=createHmac("sha256",bytes).update(id+"."+now+"."+body).digest("base64");
const h=new Headers({"webhook-id":id,"webhook-timestamp":String(now),"webhook-signature":"v1,"+signature});
test("hook accepts only an authentic fresh body",()=>{
 expect(validAuthEmailSignature(h,body,secret,now)).toBe(true);
 expect(validAuthEmailSignature(h,body+" ",secret,now)).toBe(false);
 expect(validAuthEmailSignature(h,body,secret,now+301)).toBe(false);
 expect(validAuthEmailSignature(new Headers(),body,secret,now)).toBe(false);
});
const alpha="fixture-signed-hash-A", beta="fixture-signed-hash-B";
test("recovery URLs are pinned to the production password page",()=>{
 const [m]=authEmailMessages({user:{email:"demo@example.com"},email_data:{email_action_type:"recovery",token_hash:alpha,redirect_to:"https://different.example.com"}});
 const url=new URL(m.text.split("\n\n")[1]);
 expect(url.origin).toBe("https://gnlfrpxzggvxwlycjigh.supabase.co");
 expect(url.searchParams.get("redirect_to")).toBe("https://www.in360view.co.uk/reset-password");
 expect(url.searchParams.get("token")).toBe(alpha);
 expect(url.searchParams.get("type")).toBe("recovery");
});
test("secure email change sends the right hashes to both recipients",()=>{
 const [old,next]=authEmailMessages({user:{email:"before@example.com",new_email:"after@example.com"},email_data:{email_action_type:"email_change",token_hash:alpha,token_hash_new:beta}});
 expect(old.to).toBe("before@example.com");expect(old.text).toContain("token="+beta);
 expect(next.to).toBe("after@example.com");expect(next.text).toContain("token="+alpha);
});
