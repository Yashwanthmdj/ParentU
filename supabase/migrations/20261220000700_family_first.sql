-- Ask for the caller's own families once per query and use an index, before the detailed permission check runs on each row.
-- These policies are RESTRICTIVE: they are added with AND to the existing rules, so they can only narrow access.
-- Without them, a signed-in person asking for a whole table made the server test every family's rows.
create function app.my_families() returns setof uuid language sql stable security definer set search_path = '' as $$
  select family_id from public.family_members where user_id = auth.uid() and status = 'active' $$;
create function app.my_conversations() returns setof uuid language sql stable security definer set search_path = '' as $$
  select cm.conversation_id from public.conversation_members cm join public.family_members m on m.id = cm.member_id where m.user_id = auth.uid() and m.status = 'active' $$;
revoke execute on function app.my_families(), app.my_conversations() from public;
grant execute on function app.my_families(), app.my_conversations() to authenticated;

do $$ declare t text; begin
  -- Every table with a family_id, except those whose rows belong to one person and are found by user_id.
  for t in select c.table_name from information_schema.columns c join pg_tables p on p.schemaname = 'public' and p.tablename = c.table_name
    where c.table_schema = 'public' and c.column_name = 'family_id'
      and exists (select 1 from pg_policies q where q.schemaname = 'public' and q.tablename = c.table_name and coalesce(q.qual, '') not like '%user_id = auth.uid()%')
  loop
    execute format('create policy family_first on public.%I as restrictive for all to authenticated using (family_id = any (array(select app.my_families())))', t);
    if not exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0] where i.indrelid = format('public.%I', t)::regclass and a.attname = 'family_id' and i.indpred is null) then
      execute format('create index on public.%I (family_id)', t);
    end if;
  end loop;
end $$;
create policy family_first on public.families as restrictive for all to authenticated using (id = any (array(select app.my_families())));
create policy conversation_first on public.messages as restrictive for all to authenticated using (conversation_id = any (array(select app.my_conversations())));
create index on public.reactions (member_id);
create policy family_first on public.reactions as restrictive for all to authenticated using (member_id = any (array(select id from public.family_members)));
create policy family_first on public.pickup_events as restrictive for all to authenticated using (pickup_id = any (array(select id from public.pickup_requests)));
create policy family_first on public.emergency_deliveries as restrictive for all to authenticated using (alert_id = any (array(select id from public.emergency_alerts)));

-- Deleting a child, document or message must not scan every table that points at it.
do $$ declare r record; begin
  for r in select c.conrelid::regclass as t, a.attname as col from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1] and i.indpred is null) group by 1, 2
  loop execute format('create index on %s (%I) where %I is not null', r.t, r.col, r.col); end loop;
end $$;
