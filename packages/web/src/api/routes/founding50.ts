import { sendAdminMobilePush } from "../lib/mobile-push";
import { createHash, createHmac, randomBytes } from "node:crypto";
import type { Context } from "hono";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import { adminOnly } from "../middleware/auth";
import { emailConfigured, emailShell, NOTIFY_EMAIL, sendEmail } from "../lib/email";
import { foundingPosition, tokenInput, waitlistInput } from "../lib/founding50";
const CANONICAL = "https://www.in360view.co.uk";
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const isSiteOrigin = (c: Context) => {
  const origin = c.req.header("origin");
  if (!origin) return false;
  return origin === CANONICAL || origin === "https://in360view.co.uk" ||
    (!process.env.VERCEL && process.env.NODE_ENV !== "production" && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
};
async function payload(c: Context) {
  if (!isSiteOrigin(c) || !c.req.header("content-type")?.startsWith("application/json")) return null;
  try { return await c.req.json(); } catch { return null; }
}
export async function joinFounding50(c: Context) {
  c.header("Cache-Control", "no-store");
  const vals = waitlistInput.safeParse(await payload(c));
  if (!vals.success) return c.json({ error: "Check your name, email and role, then try again." }, 400);
  const { firstName, email, role, device, practice, website } = vals.data;
  if (website) return c.json({ ok: true });
  if (!emailConfigured()) return c.json({ error: "Signups are temporarily unavailable. Please try again later." }, 503);
  const token = randomBytes(32).toString("base64url"), hash = digest(token);
  const providerIp = c.req.header("x-vercel-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const ip = createHmac("sha256", process.env.RESEND_API_KEY!).update("founding50:" + providerIp).digest("hex");
  try {
    const result = await db.transaction(async tx => {
      // Serialize public verification-email reservations across serverless instances.
      await tx.execute(sql`select pg_advisory_xact_lock(69501002)`);
      await tx.execute(sql`delete from public.founding50_waitlist where verified_at is null and requested_at < now() - interval '2 days'`);
      const old = await tx.execute<{ verified_at: string | null; recent: boolean }>(sql`
        select verified_at, requested_at > now() - interval '10 minutes' as recent
        from public.founding50_waitlist where email = ${email}`);
      if (old[0]?.verified_at || old[0]?.recent) return "duplicate";
      await tx.execute(sql`delete from public.founding50_send_attempts where requested_at < now() - interval '1 day'`);
      const totals = await tx.execute<{ per_ip:number; all_pending:number }>(sql`
        select count(*) filter (where ip_key = ${ip} and requested_at > now() - interval '1 hour')::int as per_ip, count(*)::int as all_pending
        from public.founding50_send_attempts`);
      if (totals[0].per_ip >= 6 || totals[0].all_pending >= 80) return "limited";
      await tx.execute(sql`
        insert into public.founding50_waitlist (email,first_name,role,device,practice_session,ip_key,token_hash,offer_version)
        values (${email},${firstName},${role},${device ?? null},${practice},${ip},${hash},'intro-14d-v2')
        on conflict (email) do update set first_name=excluded.first_name, role=excluded.role, device=excluded.device,
        practice_session=excluded.practice_session, ip_key=excluded.ip_key, token_hash=excluded.token_hash, requested_at=now()
        where founding50_waitlist.verified_at is null`);
      await tx.execute(sql`insert into public.founding50_send_attempts(ip_key) values (${ip})`);
      return "send";
    });
    if (result === "limited") return c.json({error:"Too many requests. Please try again later."},429);
    if (result === "send") {
      const link = CANONICAL + "/founding-50#confirm=" + token;
      try {
        await sendEmail({ to:email, replyTo:NOTIFY_EMAIL, subject:"Confirm your In360View Founding 50 waitlist signup",
          text:`Confirm your email for the In360View waitlist: ${link}\n\nThe link lasts 48 hours. If you didn’t request this, ignore this email. No account or subscription is started.`,
          html:emailShell("Confirm your waitlist signup", `<p>Use the link below to confirm your email and join the In360View waitlist.</p><p><a href="${link}">Confirm my email</a></p><p>The link lasts 48 hours. No account or subscription is started. If you didn’t request this, ignore this email.</p>`),
        });
      } catch {
        // Remove only our exact reservation, not any replacement or verified row.
        await db.execute(sql`delete from public.founding50_waitlist where token_hash=${hash} and verified_at is null`);
        return c.json({error:"We couldn't send the confirmation email. Please try again later."},503);
      }
    }
    return c.json({ok:true});
  } catch {
    return c.json({error:"Signups are temporarily unavailable. Please try again later."},503);
  }
}
export async function confirmFounding50(c: Context) {
  c.header("Cache-Control","no-store");
  const v=tokenInput.safeParse(await payload(c));
  if(!v.success) return c.json({error:"That link isn't valid. Request a new one from the waitlist."},400);
  const hash=digest(v.data.token);
  try {
    const position=await db.transaction(async tx=>{
      // The shared counter row is locked before eligibility is checked. A repeat
      // click, expired token or rollback cannot consume a Founding 50 position.
      await tx.execute(sql`select last_position from public.founding50_counter where singleton for update`);
      const row=await tx.execute<{email:string;offer_version:string}>(sql`select email,offer_version from public.founding50_waitlist
        where token_hash=${hash} and verified_at is null and requested_at > now() - interval '2 days' for update`);
      if (!row[0]) return null;
      const next=await tx.execute<{last_position:number}>(sql`update public.founding50_counter set last_position=last_position+1 where singleton returning last_position`);
      const n=next[0].last_position;
      await tx.execute(sql`update public.founding50_waitlist set verified_at=now(),position=${n},token_hash=null,ip_key=null where email=${row[0].email}`);
      return { position:n, offerVersion:row[0].offer_version };
    });
    if(position===null) return c.json({error:"This link is expired or already used. If you already confirmed, your place is saved."},400);
    await sendAdminMobilePush();
    return c.json({ok:true, founding:foundingPosition(position.position), offerVersion:position.offerVersion});
  } catch { return c.json({error:"We couldn't confirm your email right now. Please try again later."},503); }
}
export const founding50Admin = {
  remove:adminOnly.input(z.object({position:z.number().int().positive(),email:z.email().max(254)})).handler(async ({input})=>{
    // Match both fields to avoid deleting a stale selection. Never alter the position counter.
    const rows=await db.execute<{position:number}>(sql`delete from public.founding50_waitlist
      where verified_at is not null and position = ${input.position} and email = ${input.email} returning position`);
    return {removed:rows.length===1};
  }),
  list:adminOnly.input(z.object({after:z.number().int().min(0).default(0)})).handler(async ({input})=>{
    const rows=await db.execute<{first_name:string;email:string;role:string;device:string|null;practice_session:boolean;position:number;verified_at:string;offer_version:string}>(sql`
      select first_name,email,role,device,practice_session,position,verified_at,offer_version from public.founding50_waitlist
      where position > ${input.after} order by position limit 101`);
    return {rows:rows.slice(0,100),more:rows.length>100};
  }),
};
