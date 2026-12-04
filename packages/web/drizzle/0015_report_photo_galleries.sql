create table public.report_photo_galleries (
 id text primary key,
 report_id text not null references public.reports(id) on delete cascade,
 manifest jsonb not null,
 created_at timestamptz not null default now(),
 revoked_at timestamptz
);
create index report_photo_galleries_report_idx on public.report_photo_galleries(report_id);
alter table public.report_photo_galleries enable row level security;
revoke all on public.report_photo_galleries from public,anon,authenticated;
