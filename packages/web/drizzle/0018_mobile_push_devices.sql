-- Native administrator devices only. Only the API DB role may access tokens.
create table public.mobile_push_devices (
  token text primary key check (length(token) <= 160),
  user_id uuid not null references public.profiles(id) on delete cascade,
  revoke_hash text not null unique check (revoke_hash ~ '^[0-9a-f]{64}$'),
  platform text not null check (platform in ('ios','android')),
  renewed_at timestamptz not null default now()
);
create index mobile_push_devices_user_idx on public.mobile_push_devices(user_id,renewed_at desc);
alter table public.mobile_push_devices enable row level security;
revoke all on public.mobile_push_devices from public,anon,authenticated;
