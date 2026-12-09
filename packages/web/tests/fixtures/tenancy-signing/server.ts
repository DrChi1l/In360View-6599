import { PGlite } from "/tmp/sign-test/node_modules/@electric-sql/pglite/dist/index.js";
import { PGLiteSocketServer } from "/tmp/sign-test/node_modules/@electric-sql/pglite-socket/dist/index.js";
import { SignJWT, exportJWK, generateKeyPair } from "/tmp/in360-sign/packages/web/node_modules/jose/dist/webapi/index.js";
import {writeFileSync} from "node:fs";

const a="31f20be2-76e5-4571-ade2-affc72bb00dc",b="4d7e84e3-577f-4d20-90a3-0e79a128e5f7",c="7c65cd85-eb20-4290-bee4-ae18731e43ed";
const url="http://127.0.0.1:4217";
const d=await PGlite.create();
await d.exec(`create role anon; create role authenticated; create table profiles(id uuid primary key,email text not null,name text not null,role text not null, report_logo text, company_name text, phone text,disabled boolean not null default false,created_at timestamp default now(),updated_at timestamp default now()); create table subscriptions(user_id text primary key,id text,status text,plan text,payment_status text,price_amount real,currency text,trial_ends_at timestamp,current_period_start timestamp,current_period_end timestamp,created_at timestamp,updated_at timestamp,stripe_customer_id text,stripe_subscription_id text,stripe_price_id text,seats int,cancel_at_period_end boolean); insert into profiles(id,email,name,role) values ('${a}','owner@example.invalid','Fixture Owner','landlord'),('${b}','second@example.invalid','Other Fixture','landlord'),('${c}','clerk@example.invalid','Clerk Fixture','clerk'); `);
await d.exec(await Bun.file(web+"/drizzle/0019_tenancy_agreement_signing.sql").text());
const perms = await d.query(`select has_table_privilege('anon','tenancy_agreements','SELECT') as anon_read, has_table_privilege('authenticated','tenancy_agreement_signers','SELECT') as auth_read`);
if(perms.rows[0]?.anon_read || perms.rows[0]?.auth_read) throw new Error("Unexpected table access");
const socket=new PGLiteSocketServer({db:d,port:55193,host:"127.0.0.1"});await socket.start();
process.env.DATABASE_URL="postgres://postgres:fixture@127.0.0.1:55193/postgres";
process.env.SUPABASE_URL=url;
process.env.TENANCY_SIGNING_ENABLED="1";
const {privateKey,publicKey}=await generateKeyPair("ES256");
const jwk={...await exportJWK(publicKey),kid:"fixture-only",alg:"ES256"};
const users=await Promise.all([[a,"owner"],[b,"second"],[c,"clerk"]].map(async ([id,name])=>{
 const email=name+"@example.invalid";
 const access_token=await new SignJWT({email}).setAudience("authenticated").setIssuer(url+"/auth/v1").setSubject(id).setProtectedHeader({alg:"ES256",kid:"fixture-only"}).setIssuedAt().setExpirationTime("2h").sign(privateKey);
 return {access_token,refresh_token:"fixture",token_type:"bearer",expires_at:Math.floor(Date.now()/1000)+7200,user:{id,email,aud:"authenticated",app_metadata:{},user_metadata:{}}};
}));
Bun.serve({port:4217,hostname:"127.0.0.1",fetch:req=>new URL(req.url).pathname.endsWith("jwks.json") ? Response.json({keys:[jwk]}) : Response.json({})});
const {default:app}=await import(web+"/src/api/index.ts");
const base=web+"/dist";
Bun.serve({port:4218,hostname:"127.0.0.1",async fetch(req){
 const url=new URL(req.url);
 if(url.pathname.startsWith("/api")) return app.fetch(req);
 const f=Bun.file(base+url.pathname);
 if(url.pathname!=="/"&&await f.exists()) return new Response(f);
 return new Response(Bun.file(base+"/index.html"));
}});
writeFileSync(resolve(output,"sessions.json"),JSON.stringify(users),{mode:0o600});
console.log("Fictional local signing fixture ready.");
