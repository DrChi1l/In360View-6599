import { expect, test } from "bun:test";
import { foundingPosition,tokenInput,waitlistInput } from "../src/api/lib/founding50";
const valid={firstName:" Test ",email:" DEMO@Example.com ",role:"clerk"};
test("normalises an email before storage and limits signup data",()=>{
 expect(waitlistInput.parse(valid)).toEqual({firstName:"Test",email:"demo@example.com",role:"clerk",practice:false});
 expect(waitlistInput.safeParse({...valid,role:"admin"}).success).toBe(false);
 expect(waitlistInput.safeParse({...valid,otherEmail:"extra@example.com"}).success).toBe(false);
 expect(waitlistInput.safeParse({...valid,firstName:"Test\nName"}).success).toBe(false);
 expect(waitlistInput.safeParse({...valid,device:"android",practice:true}).success).toBe(true);
});
test("only the first 50 unique confirmed positions are founding members",()=>{
 expect([0,1,50,51].map(foundingPosition)).toEqual([false,true,true,false]);
});
test("confirmation accepts only a single fixed-length URL-safe token",()=>{
 expect(tokenInput.safeParse({token:"x".repeat(43)}).success).toBe(true);
 expect(tokenInput.safeParse({token:"x".repeat(44)}).success).toBe(false);
 expect(tokenInput.safeParse({token:"\"".repeat(43)}).success).toBe(false);
});

import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

test("offer migration and waitlist retries preserve previously assigned terms", async () => {
 const pg = new PGlite();
 try {
  await pg.exec("create role anon; create role authenticated;");
  await pg.exec(readFileSync(new URL("../drizzle/0016_founding50_waitlist.sql",import.meta.url),"utf8"));
  await pg.exec(`insert into public.founding50_waitlist (email,first_name,role,token_hash)
    values ('prior@example.invalid','Prior','clerk','prior-token'),
           ('confirmed@example.invalid','Confirmed','clerk',null);
    update public.founding50_waitlist set verified_at=now(),position=1 where email='confirmed@example.invalid';`);
  const migration=readFileSync(new URL("../drizzle/0029_founding50_offer_version.sql",import.meta.url),"utf8");
  await pg.exec(migration);
  await pg.exec(migration);
  const join = (email:string) => pg.query(`insert into public.founding50_waitlist
    (email,first_name,role,device,practice_session,ip_key,token_hash,offer_version)
    values ($1,'New','clerk',null,false,'fake-ip',$2,'intro-14d-v2')
    on conflict (email) do update set first_name=excluded.first_name, role=excluded.role, device=excluded.device,
    practice_session=excluded.practice_session, ip_key=excluded.ip_key, token_hash=excluded.token_hash, requested_at=now()
    where founding50_waitlist.verified_at is null`,[email,email+"-token"]);
  await join("prior@example.invalid");
  await join("confirmed@example.invalid");
  await join("new@example.invalid");
  const rows = await pg.query("select email, first_name, offer_version from public.founding50_waitlist order by email");
  expect(rows.rows).toEqual([
   {email:"confirmed@example.invalid",first_name:"Confirmed",offer_version:"founding-original-v1"},
   {email:"new@example.invalid",first_name:"New",offer_version:"intro-14d-v2"},
   {email:"prior@example.invalid",first_name:"New",offer_version:"founding-original-v1"},
  ]);
 } finally { await pg.close(); }
});
