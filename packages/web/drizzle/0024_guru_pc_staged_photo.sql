-- Staged, non-client images only. The encryption key stays outside this table.
alter table public.guru_pc_fixture_pilot
  add column kind text not null default 'fixture' check (kind in ('fixture','staged')),
  add column staged_room text check (length(staged_room) <= 80),
  add column staged_sealed text check(length(staged_sealed) <= 670000);
alter table public.guru_pc_fixture_pilot add constraint guru_pc_staged_shape check (
  (kind='fixture' and staged_room is null and staged_sealed is null)
  or (kind='staged' and staged_room is not null and (staged_sealed is null or state='queued'))
);

-- Independent cleanup: expiry must not rely on the browser or PC doing another request.
-- This project already runs pg_cron. If it is unavailable, stop rather than activate staged uploads.
select cron.schedule('in360view-guru-staged-expiry','* * * * *',
 $$delete from public.guru_pc_fixture_pilot where kind='staged' and staged_sealed is not null and expires_at <= now()$$);
