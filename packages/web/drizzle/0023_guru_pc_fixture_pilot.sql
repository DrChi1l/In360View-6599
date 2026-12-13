-- The private PC bridge smoke test stores only one synthetic fixture job per account.
create table public.guru_pc_fixture_pilot (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  id uuid not null unique,
  state text not null check (state in ('queued','running','complete','failed')),
  lease uuid,
  suggestion text check (length(suggestion) <= 80),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);
alter table public.guru_pc_fixture_pilot enable row level security;
revoke all on public.guru_pc_fixture_pilot from public, anon, authenticated;

-- Only a hash of the short-lived code is retained, never the code itself.
create table public.guru_pc_pairings (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  code_digest text not null check (code_digest ~ '^[0-9a-f]{64}$'),
  paired_until timestamptz not null
);
alter table public.guru_pc_pairings enable row level security;
revoke all on public.guru_pc_pairings from public, anon, authenticated;
