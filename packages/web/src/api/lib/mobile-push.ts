import { googlePushCredentials, googlePushToken, sendGoogleEnquiryBatch } from "./google-push";
import { applePushCredentials, applePushToken, sendAppleEnquiryBatch } from "./apple-push";
import { sql } from "drizzle-orm";
import { db } from "../database";
import { mobilePushMessage, mobilePushToken } from "./mobile-push-message";

export function mobilePushConfigured() { return Boolean(process.env.IN360VIEW_EXPO_PUSH_ACCESS_TOKEN?.trim()); }

/** Called only after a booking or confirmation has committed. A push outage cannot fail either workflow. */
export async function sendAdminMobilePush() {
  const access = process.env.IN360VIEW_EXPO_PUSH_ACCESS_TOKEN?.trim();
  if (!access) return;
  try {
    const operatorEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((s:string)=>s.trim().toLowerCase()).filter(Boolean);
    const devices = await db.execute<{token:string}>(sql`
      select d.token from public.mobile_push_devices d
      join public.profiles p on p.id = d.user_id
      where p.disabled is not true and d.renewed_at > now() - interval '7 days'
        and d.token not like 'apns:%' and d.token not like 'fcm:%'
        and (p.role = 'admin' or lower(p.email) in (select jsonb_array_elements_text(${JSON.stringify(operatorEmails)}::jsonb)))
      order by d.renewed_at desc limit 100`);
    const batch = devices.filter(d=>mobilePushToken.test(d.token)).map(d=>mobilePushMessage(d.token));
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

// Native iPhone delivery is separate from the older Expo transport. Only new
// public enquiries use it, not waitlist sign-ups or diary edits.
export function applePushConfigured(){return Boolean(applePushCredentials());}
export async function sendAppleEnquiryPush() {
 const credentials=applePushCredentials();
 if(!credentials)return;
 try {
  const operators=(process.env.ADMIN_EMAILS??"").split(",").map(s=>s.trim().toLowerCase()).filter(Boolean);
  const rows=await db.execute<{token:string}>(sql`
    select d.token from public.mobile_push_devices d
    join public.profiles p on p.id=d.user_id
    where d.platform='ios' and d.token like 'apns:%' and p.disabled is not true
      and d.renewed_at > now() - interval '90 days'
      and (p.role='admin' or lower(p.email) in (select jsonb_array_elements_text(${JSON.stringify(operators)}::jsonb)))
    order by d.renewed_at desc limit 100`);
  const tokens=rows.map(row=>row.token).filter(token=>applePushToken.test(token));
  const replies=await sendAppleEnquiryBatch(tokens,credentials);
  let errors=0;
  await Promise.all(replies.map(async (reply,index)=>{
   if(reply.status===410&&reply.reason==="Unregistered"&&reply.invalidatedAt){
    // An old provider response must not remove a more recent enrolment.
    await db.execute(sql`delete from public.mobile_push_devices where token=${tokens[index]}
      and renewed_at <= ${new Date(reply.invalidatedAt).toISOString()}::timestamptz`);
   } else if(reply.status!==200)errors++;
  }));
  if(errors)console.warn("Apple enquiry notifications not accepted",errors);
 } catch {console.warn("Apple enquiry push unavailable; the enquiry remains in the inbox");}
}

export function googlePushConfigured(){return Boolean(googlePushCredentials());}
export async function sendGoogleEnquiryPush() {
 const credentials=googlePushCredentials();
 if(!credentials)return;
 try {
  const operators=(process.env.ADMIN_EMAILS??"").split(",").map(s=>s.trim().toLowerCase()).filter(Boolean);
  const rows=await db.execute<{token:string;renewed_at:Date|string}>(sql`
    select d.token,d.renewed_at from public.mobile_push_devices d
    join public.profiles p on p.id=d.user_id
    where d.platform='android' and d.token like 'fcm:%' and p.disabled is not true
      and d.renewed_at > now() - interval '90 days'
      and (p.role='admin' or lower(p.email) in (select jsonb_array_elements_text(${JSON.stringify(operators)}::jsonb)))
    order by d.renewed_at desc limit 100`);
  const eligible=new Map(rows.filter(row=>googlePushToken.test(row.token)).map(row=>[row.token,row.renewed_at]));
  const replies=await sendGoogleEnquiryBatch([...eligible.keys()],credentials);
  let errors=eligible.size-replies.length;
  await Promise.all(replies.map(async result=>{
   if(result.unregistered){
    const renewed=eligible.get(result.token);
    if(renewed)await db.execute(sql`delete from public.mobile_push_devices where token=${result.token}
      and renewed_at <= ${new Date(renewed).toISOString()}::timestamptz`);
   }else if(result.status!==200)errors++;
  }));
  if(errors)console.warn("Google enquiry notifications not accepted",errors);
 } catch {console.warn("Google enquiry push unavailable; the enquiry remains in the inbox");}
}
