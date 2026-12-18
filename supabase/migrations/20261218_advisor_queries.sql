-- What customers ask the fragrance advisor, to learn real phrasing.
-- Anyone (anon) may insert; only a signed-in admin may read; nobody may edit.
-- The client strips emails and phone numbers before inserting.
create table if not exists public.advisor_queries (
  id bigint generated always as identity primary key,
  message text not null check (char_length(message) between 1 and 300 and btrim(message) <> ''),
  intent jsonb not null check (jsonb_typeof(intent) = 'object' and pg_column_size(intent) <= 1000),
  result_count smallint not null check (result_count between 0 and 1000),
  session_id text not null check (char_length(session_id) <= 64),
  created_at timestamptz not null default now()
);

create index if not exists advisor_queries_created_at_idx on public.advisor_queries (created_at);

-- The anon key is public, so anyone could flood this table. Logging is
-- best-effort, so a daily cap is enough: far above real traffic, and it keeps
-- a flood to a few MB a day instead of filling the free-tier database.
create or replace function public.advisor_queries_daily_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $cap$
begin
  if (select count(*) from public.advisor_queries where created_at > now() - interval '1 day') >= 5000 then
    raise exception 'advisor_queries daily cap reached' using errcode = 'P0001';
  end if;
  return new;
end;
$cap$;

drop trigger if exists advisor_queries_daily_cap on public.advisor_queries;
create trigger advisor_queries_daily_cap
  before insert on public.advisor_queries
  for each row execute function public.advisor_queries_daily_cap();

alter table public.advisor_queries enable row level security;

drop policy if exists "anyone logs advisor queries" on public.advisor_queries;
create policy "anyone logs advisor queries"
  on public.advisor_queries for insert
  to anon, authenticated
  with check (true);

-- Reading is limited to signed-in users. Public sign-up must stay disabled in
-- Supabase Auth, otherwise "authenticated" means anyone.
drop policy if exists "admin reads advisor queries" on public.advisor_queries;
create policy "admin reads advisor queries"
  on public.advisor_queries for select
  to authenticated
  using (true);

-- Supabase grants everything on new public tables by default; keep only what is needed.
revoke all on public.advisor_queries from anon, authenticated;
grant insert on public.advisor_queries to anon, authenticated;
grant select on public.advisor_queries to authenticated;
revoke all on function public.advisor_queries_daily_cap() from public, anon, authenticated;
