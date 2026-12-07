import { sql } from "drizzle-orm";
import { db } from "../database";
import { mobilePushMessage, mobilePushToken, type MobileEvent } from "./mobile-push-message";

export function mobilePushConfigured() { return Boolean(process.env.IN360VIEW_EXPO_PUSH_ACCESS_TOKEN?.trim()); }

/** A source record and its current visibility, not a client-selected push audience. */
export function mobilePushAudience(event:MobileEvent){
 if(event.kind==="booking_updated"){
  // Same contact-email rule as the booking portal, with a further verified-auth email check.
  return sql`exists (select 1 from public.booking_requests b join auth.users u on u.id=p.id
   where b.id=${event.bookingId} and u.email_confirmed_at is not null
     and lower(trim(u.email))=lower(trim(p.email)) and lower(trim(p.email))=lower(trim(b.contact_email)))`;
 }
 if(event.kind==="report_ready"){
  return sql`p.id=${event.recipientId}::uuid and p.role in ('agency','landlord') and exists (
   select 1 from public.audit_log a join public.reports r on r.id=a.entity_id
   where a.user_id=p.id::text and a.entity_id=${event.reportId}
    and a.entity_type='report_publication' and a.action='active' and r.locked_at is not null
    and (r.status='signed' or (r.type='mid_term' and r.status='completed')))`;
 }
 const emails=(process.env.ADMIN_EMAILS??"").split(",").map((s:string)=>s.trim().toLowerCase()).filter(Boolean);
 return sql`(p.role='admin' or lower(trim(p.email)) in (select jsonb_array_elements_text(${JSON.stringify(emails)}::jsonb)))`;
}

/** Call only after the corresponding change commits; a push outage never invalidates it. */
export async function sendMobilePush(event:MobileEvent) {
  const access = process.env.IN360VIEW_EXPO_PUSH_ACCESS_TOKEN?.trim();
  if (!access) return;
  try {
    const devices = await db.execute<{token:string}>(sql`
      select d.token from public.mobile_push_devices d
      join public.profiles p on p.id = d.user_id
      where p.disabled is not true and d.renewed_at > now() - interval '7 days'
        and ${mobilePushAudience(event)}
      order by d.renewed_at desc limit 100`);
    const batch = devices.filter(d=>mobilePushToken.test(d.token)).map(d=>mobilePushMessage(d.token,event.kind));
    if (!batch.length) return;
    const result = await fetch("https://exp.host/--/api/v2/push/send", {
      method:"POST", headers:{Authorization:"Bearer "+access,"Content-Type":"application/json",Accept:"application/json"},
      body:JSON.stringify(batch), signal:AbortSignal.timeout(2500),
    });
    if (!result.ok) { console.warn("Mobile push provider rejected the request",result.status); return; }
    const body = await result.json() as {data?:{status?:string;details?:{error?:string}}[]};
    if (Array.isArray(body.data)) {
      const invalid=body.data.flatMap((ticket,i)=>ticket.details?.error==="DeviceNotRegistered"&&batch[i]?[batch[i].to]:[]);
      if(invalid.length) await db.execute(sql`delete from public.mobile_push_devices where token in (${sql.join(invalid.map(t=>sql`${t}`),sql`, `)})`);
      if(body.data.some(t=>t.status==="error"&&t.details?.error!=="DeviceNotRegistered")) console.warn("Mobile push provider reported a delivery configuration error");
    }
  } catch { console.warn("Mobile push unavailable; the notification remains visible in the app"); }
}
