-- Count attempted cloud requests independently of example deletion or resetting tests.
create table public.guru_cloud_attempts (
 id text primary key,
 owner_id text not null,
 created_at timestamptz not null default now()
);
create index guru_cloud_attempts_date_idx on public.guru_cloud_attempts(created_at);
alter table public.guru_cloud_attempts enable row level security;
revoke all on public.guru_cloud_attempts from public,anon,authenticated;
