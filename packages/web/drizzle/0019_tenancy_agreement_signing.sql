-- Apply through the normal database change process before enabling the signing pilot.
begin;
create table public.tenancy_agreements (
  id uuid primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  property_label text not null check (length(property_label) between 1 and 280),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) < 40000),
  snapshot_hash text not null check (snapshot_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null,
  cancelled_at timestamptz,
  completed_at timestamptz,
  owner_signature text check (length(owner_signature) between 1 and 120),
  check ((completed_at is null) = (owner_signature is null)),
  check (completed_at is null or cancelled_at is null)
);
create index tenancy_agreements_owner_created_idx on public.tenancy_agreements(owner_id,created_at desc);
create table public.tenancy_agreement_signers (
  id uuid primary key,
  agreement_id uuid not null references public.tenancy_agreements(id) on delete cascade,
  name text not null check (length(name) between 2 and 120),
  token_hash text unique check (token_hash ~ '^[a-f0-9]{64}$'),
  code_hash text check (code_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz,
  opened_at timestamptz,
  signed_at timestamptz,
  signature text check (length(signature) between 1 and 120),
  check ((token_hash is null) = (code_hash is null)),
  check ((token_hash is null) = (expires_at is null)),
  check ((signed_at is null) = (signature is null)),
  check (signed_at is null or (opened_at is not null and opened_at <= signed_at))
);
create index tenancy_agreement_signers_agreement_idx on public.tenancy_agreement_signers(agreement_id,id);
alter table public.tenancy_agreements enable row level security;
alter table public.tenancy_agreement_signers enable row level security;
revoke all on public.tenancy_agreements,public.tenancy_agreement_signers from public,anon,authenticated;
commit;
