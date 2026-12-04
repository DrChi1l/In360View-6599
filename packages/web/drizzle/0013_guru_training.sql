-- Private, opt-in, operator-owned Guru training examples. Never expose via PostgREST.
create table public.guru_training_examples (
 id text primary key,
 owner_id text not null,
 property_group text not null,
 split text not null check (split in ('train','test')),
 room text not null,
 label text not null,
 description text not null default '',
 framing text not null check (framing in ('overview','detail','ambiguous')),
 image_jpeg text not null check (length(image_jpeg) <= 340000),
 image_hash text not null,
 created_at timestamptz not null default now(),
 baseline text,
 assisted text,
 model text,
 evaluated_at timestamptz,
 reference_ids jsonb,
 unique(owner_id,image_hash)
);
create index guru_training_owner_idx on public.guru_training_examples(owner_id,created_at);
alter table public.guru_training_examples enable row level security;
revoke all on public.guru_training_examples from public,anon,authenticated;
