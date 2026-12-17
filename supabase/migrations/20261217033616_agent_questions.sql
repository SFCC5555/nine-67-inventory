-- Questions asked to the Inventory Agent: who asked what, from which screen, which tools answered and how it ended.
-- Traceability for the AI feature, and the basis for the per-user hourly limit (counted by the server).
create table public.agent_questions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  question   text not null check (char_length(question) between 1 and 1000),
  page       text check (char_length(page) <= 200),
  status     text not null default 'started' check (status in ('started', 'answered', 'failed', 'refused')),
  tools      jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index agent_questions_user_time_idx on public.agent_questions (user_id, created_at desc);

alter table public.agent_questions enable row level security;

grant select, insert, update on public.agent_questions to authenticated;
grant all on public.agent_questions to service_role;

-- Ops leads see their own questions; admins see everyone's (usage review).
create policy "read own or admin" on public.agent_questions for select to authenticated
  using ((select public.app_role()) is not null and (user_id = (select auth.uid()) or (select public.app_role()) = 'admin'));
create policy "insert own" on public.agent_questions for insert to authenticated
  with check ((select public.app_role()) is not null and user_id = (select auth.uid()));
create policy "update own" on public.agent_questions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
