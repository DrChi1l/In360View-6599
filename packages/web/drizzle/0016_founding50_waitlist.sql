create table public.founding50_waitlist (
  email text primary key check (length(email) between 3 and 254 and email = lower(email)),
  first_name text not null check (length(first_name) between 1 and 80),
  role text not null check (role in ('clerk','aspiring','landlord','agent','other')),
  device text check (device in ('ios','android','both','web')),
  practice_session boolean not null default false,
  requested_at timestamptz not null default now(),
  ip_key text,
  token_hash text unique,
  verified_at timestamptz,
  position integer unique check (position > 0),
  constraint founding50_waitlist_verified_position_check check ((verified_at is null) = (position is null)),
  constraint founding50_waitlist_verified_token_check check (verified_at is null or (token_hash is null and ip_key is null))
);
create index founding50_requested_idx on public.founding50_waitlist(requested_at) where verified_at is null;
alter table public.founding50_waitlist enable row level security;
revoke all on public.founding50_waitlist from public,anon,authenticated;
create table public.founding50_counter (
  singleton boolean primary key default true check (singleton),
  last_position integer not null default 0 check (last_position >= 0)
);
insert into public.founding50_counter default values;
alter table public.founding50_counter enable row level security;
revoke all on public.founding50_counter from public,anon,authenticated;
create table public.founding50_send_attempts (
  ip_key text not null,
  requested_at timestamptz not null default now()
);
create index founding50_attempts_time_idx on public.founding50_send_attempts(requested_at);
alter table public.founding50_send_attempts enable row level security;
revoke all on public.founding50_send_attempts from public,anon,authenticated;
