import { googlePushToken } from "../lib/google-push";
import { createHash } from "node:crypto";
import { ORPCError } from "@orpc/server";
import type { Context } from "hono";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../database";
import { applePushToken } from "../lib/apple-push";
import { applePushConfigured, googlePushConfigured, mobilePushConfigured } from "../lib/mobile-push";
import { mobilePushToken } from "../lib/mobile-push-message";
import { adminOnly } from "../middleware/auth";

const proof = z.string().regex(/^[0-9a-f]{64}(?![\s\S])/);
const digest = (value:string) => createHash("sha256").update(value).digest("hex");
type Row =
 | {kind:"booking"; id:string; occurred_at:string; service:string|null; reference:string; position:null}
 | {kind:"waitlist"; id:string; occurred_at:string; service:null; reference:null; position:number};

export const mobileNotifications = {
  list: adminOnly.handler(async () => {
    // The existing records are the notification inbox: no extra copies of
    // booking or waitlist details and no entry for unconfirmed signups.
    const rows = await db.execute<Row>(sql`
      select * from (
        select 'booking'::text as kind, id, created_at at time zone 'UTC' as occurred_at,
          inspection_type as service, reference, null::integer as position
        from public.booking_requests where created_at >= (now() at time zone 'UTC') - interval '30 days'
        union all
        select 'waitlist'::text, 'signup-' || position, verified_at, null::text, null::text, position
        from public.founding50_waitlist where verified_at >= now() - interval '30 days'
      ) events order by occurred_at desc,id desc limit 100`);
    return {rows, pushConfigured:mobilePushConfigured(), iosApnsConfigured:applePushConfigured(), androidFcmConfigured:googlePushConfigured()};
  }),
  register: adminOnly.input(z.object({
    token:z.string().max(504), proof, platform:z.enum(["ios","android"]),
  })).handler(async ({input,context})=>{
    const apple=input.platform==="ios"&&applePushToken.test(input.token);
    const google=input.platform==="android"&&googlePushToken.test(input.token);
    if (!apple&&!google&&!mobilePushToken.test(input.token)) throw new ORPCError("BAD_REQUEST");
    if (!(apple?applePushConfigured():google?googlePushConfigured():mobilePushConfigured())) throw new ORPCError("SERVICE_UNAVAILABLE");
    const hash=digest(input.proof);
    await db.transaction(async tx=>{
      // Remove rotated tokens belonging to this installation before renewing it.
      await tx.execute(sql`delete from public.mobile_push_devices where revoke_hash=${hash} and token<>${input.token}`);
      await tx.execute(sql`insert into public.mobile_push_devices (token,user_id,revoke_hash,platform)
        values (${input.token},${context.user.id},${hash},${input.platform})
        on conflict (token) do update set user_id=excluded.user_id,revoke_hash=excluded.revoke_hash,
          platform=excluded.platform,renewed_at=now()`);
      await tx.execute(sql`delete from public.mobile_push_devices where renewed_at < now() - interval '90 days'
        or (token not like 'apns:%' and token not like 'fcm:%' and renewed_at < now() - interval '7 days')`);
    });
    return {ok:true};
  }),
};

/** A device can revoke only its own unguessable registration after signing out offline. */
export async function revokeMobileNotificationDevice(c:Context) {
  const value=proof.safeParse((await c.req.json().catch(()=>null))?.proof);
  if (!value.success) return c.json({error:"Invalid device proof"},400);
  await db.execute(sql`delete from public.mobile_push_devices where revoke_hash=${digest(value.data)}`);
  return c.body(null,204);
}
