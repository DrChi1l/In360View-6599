-- Run in the Supabase SQL editor before enabling client publication.
-- Retire the previous blanket mobile admin SELECT policies. The existing owner-only
-- policies remain in place. Web server enforces the equivalent owner restrictions.
begin;
do $$
declare t text;
begin
  foreach t in array array['properties','reports','rooms','items','photos','meter_readings','key_sets','signatures','profiles','alarm_checks','scheduled_inspections','invoices'] loop
    if to_regclass(format('public.%I', t)) is not null then
      execute format('drop policy if exists app_admin_read on public.%I',t);
    end if;
  end loop;
end $$;
drop policy if exists app_admin_media_read on storage.objects;
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
commit;
