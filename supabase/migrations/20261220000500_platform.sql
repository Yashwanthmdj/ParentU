-- AI metering, platform administration, scheduled jobs, storage policies, account lifecycle, realtime and function grants.
create table public.ai_conversations (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, family_id uuid not null references public.families(id) on delete cascade,
  child_id uuid references public.children(id) on delete cascade, title text not null default '', created_at timestamptz not null default now());
create table public.ai_messages (id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.ai_conversations(id) on delete cascade, role text not null check (role in ('user','assistant')),
  body text not null check (char_length(body) <= 8000), sources jsonb not null default '[]', engine text not null default 'local' check (engine in ('local','external')), created_at timestamptz not null default now());
create index on public.ai_messages(conversation_id, created_at);
create table public.ai_usage (id bigint generated always as identity primary key, family_id uuid not null references public.families(id) on delete cascade, user_id uuid, feature text not null, provider text, model text,
  input_tokens int not null default 0, output_tokens int not null default 0, cost_micros bigint not null default 0, status text not null default 'reserved' check (status in ('reserved','done','failed')), created_at timestamptz not null default now());
create index on public.ai_usage(family_id, created_at);
create table public.ai_cache (family_id uuid not null references public.families(id) on delete cascade, feature text not null, input_hash text not null, output jsonb not null, created_at timestamptz not null default now(), primary key (family_id, feature, input_hash));
alter table public.ai_conversations enable row level security; alter table public.ai_messages enable row level security; alter table public.ai_usage enable row level security; alter table public.ai_cache enable row level security;
create policy own on public.ai_conversations for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and app.is_member(family_id) and (child_id is null or app.can(family_id, child_id, 'profile')));
create policy own on public.ai_messages for all to authenticated using (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = auth.uid())) with check (exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = auth.uid()));
create policy read on public.ai_usage for select to authenticated using (app.is_core(family_id));
grant select, insert, update, delete on public.ai_conversations to authenticated; grant select, insert, delete on public.ai_messages to authenticated; grant select on public.ai_usage to authenticated;

-- Runs as the signed-in user. Checks consent, region flag and monthly limit, then reserves one unit atomically.
create function public.reserve_ai(p_family uuid, p_feature text) returns bigint language plpgsql security definer set search_path = '' as $$
declare r bigint; region text;
begin
  if not app.is_core(p_family) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select country into region from public.families where id = p_family for update;
  if not app.flag('ai_external', region) then raise exception 'ai_unavailable'; end if;
  if not exists (select 1 from public.consent_records where user_id = auth.uid() and purpose = 'ai_processing' and withdrawn_at is null) then raise exception 'consent_required'; end if;
  if (select count(*) from public.ai_usage where family_id = p_family and status <> 'failed' and created_at >= date_trunc('month', now())) >= app.plan_limit(p_family, 'ai_monthly') then raise exception 'ai_limit'; end if;
  insert into public.ai_usage(family_id, user_id, feature) values (p_family, auth.uid(), p_feature) returning id into r;
  return r;
end $$;

-- ---------- administration ----------
create table public.platform_admins (user_id uuid primary key references auth.users(id) on delete cascade, role text not null check (role in ('super','support','finance','analyst')), created_at timestamptz not null default now());
create table public.admin_audit_logs (id bigint generated always as identity primary key, admin_id uuid not null, action text not null, subject text, detail jsonb not null default '{}', created_at timestamptz not null default now());
create table public.announcements (id uuid primary key default gen_random_uuid(), title text not null check (char_length(title) <= 120), body text not null check (char_length(body) <= 1000), starts_at timestamptz not null default now(), ends_at timestamptz, created_at timestamptz not null default now());
create table public.support_tickets (id uuid primary key default gen_random_uuid(), user_id uuid default auth.uid() references auth.users(id) on delete set null, email text, subject text not null check (char_length(subject) between 1 and 160), body text not null check (char_length(body) between 1 and 4000),
  status text not null default 'open' check (status in ('open','waiting','closed')), reply text check (char_length(reply) <= 4000), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.waitlist_signups (email text primary key check (char_length(email) <= 254), country text, created_at timestamptz not null default now());
create table public.app_errors (id bigint generated always as identity primary key, source text not null check (source in ('web','mobile','function')), code text not null check (char_length(code) <= 120), created_at timestamptz not null default now());
alter table public.platform_admins enable row level security; alter table public.admin_audit_logs enable row level security; alter table public.announcements enable row level security;
alter table public.support_tickets enable row level security; alter table public.waitlist_signups enable row level security; alter table public.app_errors enable row level security;
create policy own on public.platform_admins for select to authenticated using (user_id = auth.uid());
create policy read on public.announcements for select to authenticated using (starts_at <= now() and (ends_at is null or ends_at > now()));
create policy own on public.support_tickets for select to authenticated using (user_id = auth.uid());
create policy add on public.support_tickets for insert to authenticated with check (user_id = auth.uid() and status = 'open' and reply is null);
grant select on public.platform_admins, public.announcements, public.support_tickets to authenticated;
grant insert (subject, body) on public.support_tickets to authenticated;

-- Administrators must have completed multi-factor authentication in this session (aal2).
create function app.require_admin(variadic roles text[] default '{}') returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt()->>'aal', 'aal1') <> 'aal2' then raise exception 'mfa_required' using errcode = '42501'; end if;
  if not exists (select 1 from public.platform_admins where user_id = auth.uid() and (role = 'super' or role = any(roles))) then raise exception 'not_allowed' using errcode = '42501'; end if;
end $$;
create function app.admin_log(a text, s text, d jsonb default '{}') returns void language sql security definer set search_path = '' as $$ insert into public.admin_audit_logs(admin_id, action, subject, detail) values (auth.uid(), a, s, d) $$;

-- Aggregates only. There is deliberately no admin function that returns a child, location, document, message or health row.
create function public.admin_overview() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_admin('support','finance','analyst');
  return jsonb_build_object(
    'accounts', (select count(*) from auth.users where not coalesce(is_anonymous, false)), 'families', (select count(*) from public.families),
    'active_families_7d', (select count(distinct family_id) from public.audit_logs where created_at > now() - interval '7 days'),
    'active_families_30d', (select count(distinct family_id) from public.audit_logs where created_at > now() - interval '30 days'),
    'retained_30d', (select jsonb_build_object('cohort', count(*), 'active', count(*) filter (where exists (select 1 from auth.sessions s where s.user_id = u.id and s.updated_at > now() - interval '7 days'))) from auth.users u where u.created_at < now() - interval '30 days' and not coalesce(is_anonymous, false)),
    'subscriptions', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.subscriptions group by status) x),
    'revenue', (select coalesce(jsonb_agg(x), '[]') from (select currency, sandbox, sum(case when event_type = 'refunded' then -amount_minor else amount_minor end) amount_minor, count(*) events from public.billing_events where outcome = 'applied' and amount_minor > 0 group by 1, 2) x),
    'storage_bytes', (select coalesce(sum(size_bytes), 0) from public.document_versions where status = 'ready'),
    'ai', (select jsonb_build_object('requests', count(*), 'input_tokens', coalesce(sum(input_tokens), 0), 'output_tokens', coalesce(sum(output_tokens), 0), 'cost_micros', coalesce(sum(cost_micros), 0)) from public.ai_usage where created_at >= date_trunc('month', now())),
    'adoption', jsonb_build_object('documents', (select count(distinct family_id) from public.documents), 'calendar', (select count(distinct family_id) from public.calendar_events), 'expenses', (select count(distinct family_id) from public.expenses),
      'messages', (select count(distinct family_id) from public.messages), 'pickup', (select count(distinct family_id) from public.pickup_requests), 'location', (select count(distinct family_id) from public.location_shares), 'circulars', (select count(distinct family_id) from public.school_circulars)),
    'push', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.notification_deliveries where updated_at > now() - interval '1 day' group by status) x),
    'errors_24h', (select coalesce(jsonb_agg(x), '[]') from (select source, code, count(*) n from public.app_errors where created_at > now() - interval '1 day' group by 1, 2 order by 3 desc limit 20) x),
    'database_bytes', pg_catalog.pg_database_size(current_database()), 'waitlist', (select count(*) from public.waitlist_signups), 'open_tickets', (select count(*) from public.support_tickets where status <> 'closed'));
end $$;
create function public.admin_list(p_kind text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  case p_kind
    when 'tickets' then perform app.require_admin('support'); return (select coalesce(jsonb_agg(t order by t.created_at desc), '[]') from (select id, subject, body, status, reply, created_at from public.support_tickets order by created_at desc limit 200) t);
    when 'flags' then perform app.require_admin('support','analyst'); return (select coalesce(jsonb_agg(f order by f.key), '[]') from public.feature_flags f);
    when 'plans' then perform app.require_admin('finance','analyst'); return (select jsonb_agg(p order by p.id) from public.plans p);
    when 'audit' then perform app.require_admin(); return (select coalesce(jsonb_agg(a order by a.id desc), '[]') from (select * from public.admin_audit_logs order by id desc limit 200) a);
    when 'announcements' then perform app.require_admin('support'); return (select coalesce(jsonb_agg(a order by a.starts_at desc), '[]') from public.announcements a);
    else raise exception 'invalid_kind'; end case;
end $$;
-- Account lookup needs an exact email and a written reason, and returns account state only.
create function public.admin_find_account(p_email text, p_reason text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform app.require_admin('support');
  if char_length(btrim(p_reason)) < 10 then raise exception 'reason_required'; end if;
  select jsonb_build_object('user_id', u.id, 'created_at', u.created_at, 'email_confirmed', u.email_confirmed_at is not null, 'suspended', coalesce(u.banned_until > now(), false), 'family_count', (select count(*) from public.family_members m where m.user_id = u.id and m.status = 'active')) into r from auth.users u where u.email = lower(btrim(p_email));
  perform app.admin_log('account.lookup', r->>'user_id', jsonb_build_object('reason', p_reason, 'found', r is not null));
  return r;
end $$;
create function public.admin_action(p_action text, p_subject text, p_value jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  case p_action
    when 'ticket.reply' then perform app.require_admin('support'); update public.support_tickets set reply = p_value->>'reply', status = coalesce(p_value->>'status', 'waiting'), updated_at = now() where id = p_subject::uuid;
    when 'flag.set' then perform app.require_admin(); update public.feature_flags set enabled = (p_value->>'enabled')::boolean, regions = coalesce((select array_agg(x) from jsonb_array_elements_text(p_value->'regions') x), '{}'), updated_at = now() where key = p_subject;
    when 'plan.prices' then perform app.require_admin('finance'); update public.plans set prices = p_value where id = p_subject;
    when 'announce' then perform app.require_admin('support'); insert into public.announcements(title, body, ends_at) values (p_value->>'title', p_value->>'body', (p_value->>'ends_at')::timestamptz);
    when 'account.suspend' then perform app.require_admin('support');
      if exists (select 1 from public.platform_admins where user_id = p_subject::uuid) or char_length(btrim(coalesce(p_value->>'reason', ''))) < 10 then raise exception 'not_allowed' using errcode = '42501'; end if;
      update auth.users set banned_until = now() + interval '100 years' where id = p_subject::uuid; delete from auth.sessions where user_id = p_subject::uuid;
    when 'account.restore' then perform app.require_admin('support'); update auth.users set banned_until = null where id = p_subject::uuid;
    else raise exception 'invalid_action'; end case;
  perform app.admin_log(p_action, p_subject, case when p_action = 'ticket.reply' then '{}' else p_value end);
end $$;

-- ---------- public website forms ----------
create function public.submit_public_form(p_kind text, p_email text, p_client text, p_subject text default null, p_body text default null, p_country text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 254 then raise exception 'invalid_email'; end if;
  perform app.throttle('form:' || app.hash(coalesce(p_client, '')), 5, interval '1 hour'); perform app.throttle('form:all', 500, interval '1 hour');
  if p_kind = 'waitlist' then insert into public.waitlist_signups(email, country) values (lower(p_email), p_country) on conflict do nothing;
  elsif p_kind = 'contact' then insert into public.support_tickets(user_id, email, subject, body) values (null, lower(p_email), p_subject, p_body);
  else raise exception 'invalid_kind'; end if;
end $$;
create function public.report_app_error(p_source text, p_code text) returns void language plpgsql security definer set search_path = '' as $$
begin perform app.throttle('err:' || coalesce(auth.uid()::text, 'anon'), 60, interval '1 hour'); insert into public.app_errors(source, code) values (p_source, left(p_code, 120)); end $$;

-- ---------- export and deletion ----------
create table public.data_export_requests (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create table public.deletion_requests (id uuid primary key default gen_random_uuid(), user_hash text not null, families_deleted int not null, completed_at timestamptz not null default now());
alter table public.data_export_requests enable row level security; alter table public.deletion_requests enable row level security;
create policy own on public.data_export_requests for select to authenticated using (user_id = auth.uid());
create policy add on public.data_export_requests for insert to authenticated with check (user_id = auth.uid());
grant select, insert on public.data_export_requests to authenticated;

-- SECURITY INVOKER: row level security decides what the export contains, exactly as it does in the app.
create function public.export_my_data(p_family uuid) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare out jsonb; t text; r jsonb;
begin
  insert into public.data_export_requests default values;
  out := jsonb_build_object('format', 'parentos-export-1', 'exported_at', now(), 'profile', (select to_jsonb(p) from public.profiles p where p.user_id = auth.uid()), 'consents', (select coalesce(jsonb_agg(c), '[]') from public.consent_records c));
  foreach t in array array['children','family_members','permission_grants','schools','subjects','timetable_slots','assignments','examinations','examination_results','attendance','school_circulars','packing_items','health_profiles','health_records','medical_appointments','medication_reminders','growth_measurements',
    'documents','calendar_events','tasks','expenses','budgets','memories','albums','messages','pickup_requests','saved_places','emergency_contacts','check_ins'] loop
    execute format('select coalesce(jsonb_agg(x), ''[]'') from public.%I x where x.family_id = $1', t) into r using p_family;
    out := out || jsonb_build_object(t, r);
  end loop;
  return out;
end $$;

create function public.deletion_preview() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'blocked_families', coalesce((select jsonb_agg(f.name) from public.families f join public.family_members me on me.family_id = f.id and me.user_id = auth.uid() and me.status = 'active' and me.role = 'owner'
      where exists (select 1 from public.family_members o where o.family_id = f.id and o.user_id <> me.user_id and o.status = 'active' and o.role in ('parent','guardian'))), '[]'),
    'families_to_delete', coalesce((select jsonb_agg(f.name) from public.families f join public.family_members me on me.family_id = f.id and me.user_id = auth.uid() and me.status = 'active' and me.role = 'owner'
      where not exists (select 1 from public.family_members o where o.family_id = f.id and o.user_id <> me.user_id and o.status = 'active' and o.role in ('parent','guardian'))), '[]')) $$;
-- Server code only, after re-authentication. Returns storage prefixes to erase; the caller then deletes the auth user.
create function public.prepare_account_deletion(p_user uuid) returns text[] language plpgsql security definer set search_path = '' as $$
declare fams uuid[]; kids uuid[];
begin
  if exists (select 1 from public.family_members me join public.family_members o on o.family_id = me.family_id and o.user_id <> me.user_id and o.status = 'active' and o.role in ('parent','guardian') where me.user_id = p_user and me.status = 'active' and me.role = 'owner') then raise exception 'owner_must_transfer'; end if;
  select coalesce(array_agg(family_id), '{}') into fams from public.family_members where user_id = p_user and role = 'owner' and status = 'active';
  select coalesce(array_agg(fm.user_id), '{}') into kids from public.family_members fm where fm.family_id = any(fams) and fm.role = 'child';
  delete from public.families where id = any(fams);
  delete from auth.users where id = any(kids) and is_anonymous;
  insert into public.deletion_requests(user_hash, families_deleted) values (app.hash(p_user::text), cardinality(fams));
  return (select coalesce(array_agg(x::text), '{}') from unnest(fams) x);
end $$;

-- ---------- jobs (service role, every minute) ----------
create function public.claim_deliveries(p_limit int default 100) returns table(delivery_id uuid, user_id uuid, category text, template text, params jsonb, link text, locale text, tokens text[]) language plpgsql security definer set search_path = '' as $$
begin
  return query with c as (select d.id from public.notification_deliveries d where d.status in ('queued','sending') and d.next_attempt_at <= now() order by d.next_attempt_at limit p_limit for update skip locked),
    u as (update public.notification_deliveries d set status = 'sending', attempts = attempts + 1, next_attempt_at = now() + interval '2 minutes', updated_at = now() from c where d.id = c.id returning d.id, d.notification_id)
  select u.id, n.user_id, n.category, n.template, n.params, n.link, p.locale, coalesce((select array_agg(t.token) from public.push_tokens t where t.user_id = n.user_id and t.disabled_at is null), '{}')
    from u join public.notifications n on n.id = u.notification_id join public.profiles p on p.user_id = n.user_id;
end $$;
create function public.finish_delivery(p_id uuid, p_ok boolean, p_error text default null, p_dead_tokens text[] default '{}') returns void language sql security definer set search_path = '' as $$
  update public.push_tokens set disabled_at = now() where token = any(p_dead_tokens);
  update public.notification_deliveries set status = case when p_ok then 'sent' when attempts >= 5 then 'failed' else 'queued' end, last_error = left(p_error, 200),
    next_attempt_at = now() + make_interval(secs => 30 * power(2, attempts)::int), updated_at = now() where id = p_id $$;

create function public.run_due_jobs() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; n_exp int := 0; n_hist int; purge text[];
begin
  for r in update public.pickup_requests set status = 'expired', version = version + 1, updated_at = now() where status in ('pending','reassigned','accepted') and window_end < now() - interval '2 hours' returning * loop
    insert into public.pickup_events(pickup_id, action, to_status) values (r.id, 'expire', 'expired'); n_exp := n_exp + 1;
    perform app.notify_child_scope(r.child_id, 'pickup', 'pickup', 'pickup.expired', jsonb_build_object('child', (select name from public.children where id = r.child_id)), '/pickup/' || r.id, 'pickup:' || r.id || ':expired'); end loop;
  for r in select f.id, f.location_history_days d from public.families f loop delete from public.location_history where family_id = r.id and recorded_at < now() - make_interval(days => r.d); end loop;
  delete from public.latest_locations where recorded_at < now() - interval '48 hours';
  for r in select e.*, (select timezone from public.families where id = e.family_id) tz from public.expenses e where e.paid_on is null and e.due_on between current_date - 1 and current_date + 4 loop
    if r.due_on - (now() at time zone r.tz)::date in (3, 0) then
      perform app.notify(m.user_id, m.family_id, 'expenses', case when r.due_on = (now() at time zone r.tz)::date then 'expense.due_today' else 'expense.due_soon' end, jsonb_build_object('title', r.title, 'days', r.due_on - (now() at time zone r.tz)::date), '/expenses', 'exp:' || r.id || ':' || (r.due_on - (now() at time zone r.tz)::date))
      from public.family_members m where m.family_id = r.family_id and m.status = 'active' and case when r.child_id is null then m.role in ('owner','parent','guardian') else app.member_has_access(m.id, r.child_id, 'expenses') end; end if; end loop;
  for r in select * from public.documents where deleted_at is null and expires_on - current_date in (30, 7, 1) loop
    perform app.notify(m.user_id, m.family_id, 'documents', 'document.expiring', jsonb_build_object('days', r.expires_on - current_date), '/documents/' || r.id, 'doc:' || r.id || ':' || (r.expires_on - current_date))
    from public.family_members m where m.family_id = r.family_id and m.status = 'active' and case when r.child_id is null then m.role in ('owner','parent','guardian') else app.member_has_access(m.id, r.child_id, 'documents') end; end loop;
  for r in select a.child_id, a.due_on, count(*) n, min(c.name) nm from public.assignments a join public.children c on c.id = a.child_id where a.completed_at is null and a.due_on = current_date + 1 group by 1, 2 loop
    perform app.notify(m.user_id, m.family_id, 'education', 'homework.due_tomorrow', jsonb_build_object('child', r.nm, 'count', r.n), '/child/' || r.child_id, 'hw:' || r.child_id || ':' || r.due_on) from public.family_members m join public.children c on c.id = r.child_id and c.family_id = m.family_id where app.member_has_access(m.id, r.child_id, 'education'); end loop;
  -- Recently deleted documents are kept 30 days. Storage paths are returned so the caller can erase the files.
  select coalesce(array_agg(v.storage_path), '{}') into purge from public.documents d join public.document_versions v on v.document_id = d.id where d.deleted_at < now() - interval '30 days';
  delete from public.documents where deleted_at < now() - interval '30 days';
  purge := purge || (select coalesce(array_agg(storage_path), '{}') from public.document_versions where status = 'pending' and created_at < now() - interval '1 day');
  delete from public.documents d where exists (select 1 from public.document_versions v where v.document_id = d.id and v.status = 'pending' and v.created_at < now() - interval '1 day') and not exists (select 1 from public.document_versions v where v.document_id = d.id and v.status = 'ready');
  delete from public.document_versions where status = 'pending' and created_at < now() - interval '1 day';
  delete from public.notifications where created_at < now() - interval '90 days'; delete from public.app_errors where created_at < now() - interval '30 days';
  return jsonb_build_object('expired_pickups', n_exp, 'purge_paths', to_jsonb(purge));
end $$;

-- ---------- storage ----------
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values
 ('vault', 'vault', false, 26214400, '{application/pdf,image/jpeg,image/png,image/webp}'),
 ('media', 'media', false, 52428800, '{image/jpeg,image/png,image/webp,application/pdf,audio/mp4,audio/m4a,audio/x-m4a,audio/webm,audio/mpeg,video/mp4,video/quicktime}') on conflict do nothing;
create function app.try_uuid(t text) returns uuid language plpgsql immutable set search_path = '' as $$ begin return t::uuid; exception when others then return null; end $$;
-- media paths: {family}/msg/{conversation}/{file} or {family}/mem/{child or 'family'}/{file}
create function app.media_access(n text, need_edit boolean) returns boolean language sql stable security definer set search_path = '' as $$
  select case split_part(n, '/', 2)
    when 'msg' then app.in_conversation(app.try_uuid(split_part(n, '/', 3))) and app.is_member(app.try_uuid(split_part(n, '/', 1)))
      and exists (select 1 from public.conversations where id = app.try_uuid(split_part(n, '/', 3)) and family_id = app.try_uuid(split_part(n, '/', 1)))
    when 'mem' then case when split_part(n, '/', 3) = 'family' then app.is_core(app.try_uuid(split_part(n, '/', 1)))
      else exists (select 1 from public.children c where c.id = app.try_uuid(split_part(n, '/', 3)) and c.family_id = app.try_uuid(split_part(n, '/', 1)) and app.can(c.family_id, c.id, 'memories', need_edit)) end
    else false end $$;
-- The vault bucket has no read policy: the only way to a file is authorize_document_access, which logs, then a 60-second signed URL.
create policy parentos_vault_upload on storage.objects for insert to authenticated with check (bucket_id = 'vault' and app.owns_pending_upload(name));
create policy parentos_media_upload on storage.objects for insert to authenticated with check (bucket_id = 'media' and app.media_access(name, true));
create policy parentos_media_read on storage.objects for select to authenticated using (bucket_id = 'media' and app.media_access(name, false));

-- ---------- realtime ----------
do $$ begin if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if; end $$;
alter publication supabase_realtime add table public.messages, public.reactions, public.conversation_members, public.notifications, public.pickup_requests, public.latest_locations, public.location_shares, public.check_ins, public.emergency_alerts, public.emergency_deliveries, public.packing_items, public.calendar_events, public.tasks, public.family_members;
-- Private broadcast topics (typing indicators): "conversation:{id}".
create function app.can_join_topic(t text) returns boolean language sql stable security definer set search_path = '' as $$ select split_part(t, ':', 1) = 'conversation' and app.in_conversation(app.try_uuid(split_part(t, ':', 2))) $$;
do $$ begin if to_regclass('realtime.messages') is not null then
  execute 'create policy parentos_topics_read on realtime.messages for select to authenticated using (app.can_join_topic(realtime.topic()))';
  execute 'create policy parentos_topics_send on realtime.messages for insert to authenticated with check (app.can_join_topic(realtime.topic()))'; end if; end $$;

-- ---------- grants ----------
grant all on all tables in schema public to service_role; grant usage, select on all sequences in schema public to service_role;
revoke execute on all functions in schema public from public, anon, authenticated; revoke execute on all functions in schema app from public, anon, authenticated;
grant execute on all functions in schema public to service_role; grant execute on all functions in schema app to service_role;
grant execute on function app.member_id(uuid), app.is_member(uuid), app.my_role(uuid), app.is_core(uuid), app.can(uuid, uuid, public.access_scope, boolean), app.is_self(uuid), app.can_doc(public.documents, boolean), app.can_doc_id(uuid, boolean),
  app.in_conversation(uuid), app.can_locate(uuid, uuid), app.sees_alert(uuid), app.owns_pending_upload(text), app.media_access(text, boolean), app.try_uuid(text), app.can_join_topic(text) to authenticated;
grant execute on function public.my_entitlements(uuid), public.create_family(text, text, text, text, text), public.create_child(uuid, text, date, text), public.set_grant(uuid, uuid, public.access_scope, public.access_level, timestamptz),
  public.create_invitation(uuid, public.member_role, text, text, jsonb, timestamptz, int), public.accept_invitation(text, text), public.revoke_invitation(uuid), public.remove_member(uuid), public.transfer_ownership(uuid, uuid),
  public.create_child_link_code(uuid), public.redeem_child_link_code(text), public.set_consent(text, boolean, uuid, uuid), public.my_sessions(), public.revoke_session(uuid), public.storage_usage(uuid),
  public.begin_document_upload(uuid, uuid, text, text, text, bigint, text, uuid, date), public.authorize_document_access(uuid, text, uuid), public.child_set_done(text, uuid, boolean), public.confirm_circular(uuid, text, text, jsonb, uuid),
  public.start_conversation(uuid, uuid[], text), public.message_action(uuid, text), public.mark_conversation(uuid, boolean), public.mute_conversation(uuid, timestamptz), public.conversation_list(uuid),
  public.create_pickups(uuid, uuid, timestamptz[], int, text, text), public.pickup_transition(uuid, text, int, uuid, int), public.share_location(uuid, uuid[], timestamptz, text), public.stop_sharing(uuid, uuid),
  public.report_location(double precision, double precision, real, int, timestamptz), public.check_in(uuid, text), public.raise_emergency(uuid, uuid, boolean, text, double precision, double precision, timestamptz), public.respond_emergency(uuid, text), public.emergency_status(uuid),
  public.register_push_token(text, text), public.remove_push_token(text), public.reserve_ai(uuid, text), public.admin_overview(), public.admin_list(text), public.admin_find_account(text, text), public.admin_action(text, text, jsonb),
  public.export_my_data(uuid), public.deletion_preview() to authenticated;
grant execute on function public.preview_invitation(text), public.submit_public_form(text, text, text, text, text, text), public.report_app_error(text, text) to anon, authenticated;
