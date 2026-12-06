create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('in360view-founding50-pending-retention','17 3 * * *',$cleanup$
  delete from public.founding50_waitlist
    where verified_at is null and position is null and requested_at < now() - interval '48 hours';
  delete from public.founding50_send_attempts
    where requested_at < now() - interval '1 day';
$cleanup$);
