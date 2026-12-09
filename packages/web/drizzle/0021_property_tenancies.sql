-- Apply before deploying the new report/property routes. Existing reports remain unchanged.
begin;

create table public.property_tenancies (
  id text primary key,
  property_id text not null references public.properties(id) on delete cascade,
  tenant_name text not null,
  tenant_email text,
  occupants_key text not null,
  start_date date,
  created_at timestamp(3) not null,
  constraint property_tenancies_property_id_unique unique (property_id,id),
  check (start_date is null or start_date >= date '1900-01-01')
);

create unique index property_tenancies_names_period_unique
  on public.property_tenancies (property_id, occupants_key, coalesce(start_date, date '0001-01-01'));

alter table public.property_tenancies enable row level security;
revoke all on public.property_tenancies from public, anon, authenticated;

alter table public.reports
  add column tenancy_id text,
  add column tenancy_tenant_name text,
  add column tenancy_tenant_email text,
  add constraint reports_property_tenancy_fk
    foreign key (property_id, tenancy_id) references public.property_tenancies (property_id, id);
create index reports_tenancy_idx on public.reports (tenancy_id);

commit;
