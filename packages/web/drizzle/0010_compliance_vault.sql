-- Run once in the Supabase SQL editor. Safe to run again.
-- Landlord compliance vault: certificates (gas, electrical, EPC...), share links and reminder log.
-- Written and read only by the website server, never by the app directly: row level security is on
-- with no policies and no access for app roles (same as invoices).

create table if not exists public.compliance_documents (
  id text primary key,
  user_id text not null,
  property_id text not null references public.properties (id) on delete cascade,
  kind text not null,
  title text not null,
  issue_date date,
  expiry_date date,
  storage_key text not null,
  file_name text not null,
  content_type text not null,
  size integer not null default 0,
  notes text,
  created_at timestamp (3) not null default (now() at time zone 'utc'),
  updated_at timestamp (3) not null default (now() at time zone 'utc')
);
create index if not exists compliance_documents_user_idx on public.compliance_documents (user_id);
create index if not exists compliance_documents_property_idx on public.compliance_documents (property_id);
create index if not exists compliance_documents_expiry_idx on public.compliance_documents (expiry_date);

-- Only a SHA-256 hash of the link token is stored, so a database leak does not expose live links.
create table if not exists public.compliance_shares (
  id text primary key,
  user_id text not null,
  token_hash text not null unique,
  label text,
  document_ids jsonb not null default '[]'::jsonb,
  expires_at timestamp (3) not null,
  revoked_at timestamp (3),
  created_at timestamp (3) not null default (now() at time zone 'utc')
);
create index if not exists compliance_shares_user_idx on public.compliance_shares (user_id);

-- One row per reminder sent, so the daily job never emails the same reminder twice.
create table if not exists public.compliance_reminder_log (
  document_id text not null references public.compliance_documents (id) on delete cascade,
  expiry_date date not null,
  lead_days integer not null,
  sent_at timestamp (3) not null default (now() at time zone 'utc'),
  primary key (document_id, expiry_date, lead_days)
);

alter table public.compliance_documents enable row level security;
alter table public.compliance_shares enable row level security;
alter table public.compliance_reminder_log enable row level security;
revoke all on public.compliance_documents, public.compliance_shares, public.compliance_reminder_log from anon, authenticated;
