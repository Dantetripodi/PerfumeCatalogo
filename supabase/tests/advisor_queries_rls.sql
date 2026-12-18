-- Permission test for public.advisor_queries. Run in the Supabase SQL editor
-- after the migration. Everything rolls back, so it leaves no rows behind.
-- Success: the editor reports "Success. No rows returned".
-- Failure: an exception whose message starts with "FAIL:".
begin;

-- ── Visitor (anon) ──────────────────────────────────────────────────────────
set local role anon;

-- Allowed: a visitor can log a query.
insert into public.advisor_queries (message, intent, result_count, session_id)
values ('rls test', '{}'::jsonb, 0, 'rls-test');

do $$
begin
  -- Denied: reading (no SELECT grant).
  begin
    perform 1 from public.advisor_queries limit 1;
    raise exception 'FAIL: anon can read advisor_queries';
  exception when insufficient_privilege then null;
  end;
  -- Denied: editing and deleting.
  begin
    update public.advisor_queries set message = 'tampered';
    raise exception 'FAIL: anon can update advisor_queries';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.advisor_queries;
    raise exception 'FAIL: anon can delete advisor_queries';
  exception when insufficient_privilege then null;
  end;
  -- Denied by check constraints: oversized, blank and non-object payloads.
  begin
    insert into public.advisor_queries (message, intent, result_count, session_id)
    values (repeat('x', 301), '{}'::jsonb, 0, 'rls-test');
    raise exception 'FAIL: 301-char message accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.advisor_queries (message, intent, result_count, session_id)
    values ('   ', '{}'::jsonb, 0, 'rls-test');
    raise exception 'FAIL: blank message accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.advisor_queries (message, intent, result_count, session_id)
    values ('x', '[1,2,3]'::jsonb, 0, 'rls-test');
    raise exception 'FAIL: non-object intent accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.advisor_queries (message, intent, result_count, session_id)
    values ('x', jsonb_build_object('pad', repeat('x', 2000)), 0, 'rls-test');
    raise exception 'FAIL: oversized intent accepted';
  exception when check_violation then null;
  end;
end $$;

-- ── Signed-in admin (authenticated) ─────────────────────────────────────────
reset role;
set local role authenticated;

do $$
begin
  -- Allowed: the admin can read what visitors logged.
  if not exists (select 1 from public.advisor_queries where session_id = 'rls-test') then
    raise exception 'FAIL: authenticated cannot read advisor_queries';
  end if;
  -- Denied: even the admin cannot rewrite the log.
  begin
    update public.advisor_queries set message = 'tampered' where session_id = 'rls-test';
    raise exception 'FAIL: authenticated can update advisor_queries';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
