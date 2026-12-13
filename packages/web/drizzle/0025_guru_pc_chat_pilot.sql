-- Dedicated queue: a chat test never replaces a staged photo test.
create table public.guru_pc_chat_pilot (
 owner_id uuid primary key references public.profiles(id) on delete cascade,
 id uuid not null unique,
 state text not null check (state in ('queued','running','complete','failed')),
 lease uuid,
 question_sealed text check (length(question_sealed)<=6000),
 answer_sealed text check (length(answer_sealed)<=8000),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '5 minutes',
 check (question_sealed is null or state='queued'),
 check (answer_sealed is null or state='complete')
);
alter table public.guru_pc_chat_pilot enable row level security;
revoke all on public.guru_pc_chat_pilot from public,anon,authenticated;
select cron.schedule('in360view-guru-chat-expiry','* * * * *',
 $$delete from public.guru_pc_chat_pilot where expires_at<=now()$$);
