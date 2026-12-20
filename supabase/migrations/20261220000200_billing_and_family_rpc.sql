-- Plans, entitlements and family lifecycle functions.
create table public.plans (
  id text primary key, name text not null,
  limits jsonb not null,        -- max_children, storage_mb, ai_monthly
  features text[] not null default '{}',
  prices jsonb not null default '{}',  -- {"INR":{"month":4900,"year":49900}} in minor units
  trial_days int not null default 0, active boolean not null default true
);
insert into public.plans values
 ('free','Free','{"max_children":1,"storage_mb":100,"ai_monthly":10}','{}','{}',0,true),
 ('premium','Premium Family','{"max_children":10,"storage_mb":10240,"ai_monthly":300}',
  '{advanced_analytics,ai_documents,expense_reports,advanced_pickup,extended_export}',
  '{"INR":{"month":4900,"year":49900},"USD":{"month":299,"year":2999}}',0,true);

create table public.subscriptions (
  family_id uuid primary key references public.families(id) on delete cascade,
  plan_id text not null references public.plans(id) default 'premium',
  status text not null check (status in ('trialing','active','grace','cancelled','expired')),
  provider text not null check (provider in ('revenuecat','stripe','razorpay','sandbox')),
  period text check (period in ('month','year')),
  provider_ref text, current_period_end timestamptz not null, grace_until timestamptz,
  last_event_at timestamptz not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.billing_events (
  provider text not null, event_id text not null, event_type text not null,
  family_id uuid references public.families(id) on delete set null,
  amount_minor bigint, currency text, sandbox boolean not null default true,
  occurred_at timestamptz not null, processed_at timestamptz not null default now(),
  outcome text not null, primary key (provider, event_id)
);
create index on public.billing_events(family_id, occurred_at desc);

create function app.plan(f uuid) returns public.plans language sql stable security definer set search_path = '' as $$
  select p.* from public.plans p where p.id = coalesce((
    select s.plan_id from public.subscriptions s where s.family_id = f and s.status <> 'expired'
      and greatest(s.current_period_end, coalesce(s.grace_until, s.current_period_end)) > now()), 'free') $$;
create function app.plan_limit(f uuid, k text) returns bigint language sql stable security definer set search_path = '' as $$
  select (p.limits->>k)::bigint from app.plan(f) p $$;

create function public.my_entitlements(p_family uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p public.plans; s public.subscriptions;
begin
  if not app.is_member(p_family) then raise exception 'not_allowed' using errcode = '42501'; end if;
  p := app.plan(p_family);
  select * into s from public.subscriptions where family_id = p_family;
  return jsonb_build_object('plan', p.id, 'limits', p.limits, 'features', p.features, 'status', coalesce(s.status, 'free'),
    'provider', s.provider, 'period', s.period, 'current_period_end', s.current_period_end, 'grace_until', s.grace_until);
end $$;

-- Only server code holding the service role calls this, after verifying the provider signature.
create function public.process_billing_event(p_provider text, p_event_id text, p_type text, p_family uuid, p_period text,
  p_period_end timestamptz, p_occurred_at timestamptz, p_amount_minor bigint, p_currency text, p_ref text, p_sandbox boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare result text := 'applied'; st text;
begin
  insert into public.billing_events(provider, event_id, event_type, family_id, amount_minor, currency, sandbox, occurred_at, outcome)
  values (p_provider, p_event_id, p_type, p_family, p_amount_minor, p_currency, p_sandbox, p_occurred_at, 'applied')
  on conflict do nothing;
  if not found then return 'duplicate'; end if;
  st := case p_type when 'trial_started' then 'trialing' when 'activated' then 'active' when 'renewed' then 'active'
    when 'payment_failed' then 'grace' when 'cancelled' then 'cancelled' when 'expired' then 'expired' when 'refunded' then 'expired' end;
  if st is null then result := 'ignored_type';
  elsif exists (select 1 from public.subscriptions where family_id = p_family and last_event_at > p_occurred_at) then result := 'stale';
  else
    insert into public.subscriptions(family_id, status, provider, period, provider_ref, current_period_end, grace_until, last_event_at)
    values (p_family, st, p_provider, p_period, p_ref, p_period_end, case when st = 'grace' then p_period_end + interval '7 days' end, p_occurred_at)
    on conflict (family_id) do update set status = excluded.status, provider = excluded.provider,
      period = coalesce(excluded.period, public.subscriptions.period), provider_ref = coalesce(excluded.provider_ref, public.subscriptions.provider_ref),
      current_period_end = excluded.current_period_end, grace_until = excluded.grace_until, last_event_at = excluded.last_event_at, updated_at = now();
  end if;
  update public.billing_events set outcome = result where provider = p_provider and event_id = p_event_id;
  return result;
end $$;

-- ---------- family lifecycle ----------
create function public.create_family(p_name text, p_country text, p_currency text, p_timezone text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if (select count(*) from public.families where created_by = auth.uid()) >= 5 then raise exception 'too_many_families'; end if;
  insert into public.families(name, country, currency, timezone, created_by) values (btrim(p_name), p_country, p_currency, p_timezone, auth.uid()) returning id into f;
  insert into public.family_members(family_id, user_id, role, display_name) values (f, auth.uid(), 'owner', btrim(p_display_name));
  update public.profiles set display_name = btrim(p_display_name), country = p_country, timezone = p_timezone where user_id = auth.uid();
  perform app.audit(f, null, 'family.created');
  return f;
end $$;

create function public.create_child(p_family uuid, p_name text, p_dob date default null, p_color text default 'apricot')
returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid; m uuid := app.member_id(p_family);
begin
  if not app.is_core(p_family) then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform 1 from public.families where id = p_family for update;  -- serialises the limit check
  if (select count(*) from public.children where family_id = p_family and archived_at is null) >= app.plan_limit(p_family, 'max_children') then
    raise exception 'plan_limit_children'; end if;
  insert into public.children(family_id, name, date_of_birth, avatar_color) values (p_family, btrim(p_name), p_dob, p_color) returning id into c;
  insert into public.permission_grants(family_id, child_id, member_id, scope, level, granted_by)
    select p_family, c, m, s, 'edit', auth.uid() from unnest(enum_range(null::public.access_scope)) s;
  insert into public.consent_records(user_id, family_id, child_id, purpose) values (auth.uid(), p_family, c, 'child_data');
  perform app.audit(p_family, c, 'child.created');
  return c;
end $$;

create function public.set_grant(p_member uuid, p_child uuid, p_scope public.access_scope, p_level public.access_level, p_expires_at timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
declare f uuid; r public.member_role;
begin
  select c.family_id, m.role into f, r from public.children c join public.family_members m on m.family_id = c.family_id and m.id = p_member where c.id = p_child;
  if f is null or not app.can(f, p_child, 'manage', true) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if r = 'child' then raise exception 'child_grants_fixed'; end if;
  if p_scope = 'manage' and p_level is not null and r not in ('owner','parent','guardian') then raise exception 'role_cannot_manage'; end if;
  perform 1 from public.children where id = p_child for update;
  update public.permission_grants set revoked_at = now() where member_id = p_member and child_id = p_child and scope = p_scope and revoked_at is null;
  if p_level is not null then
    insert into public.permission_grants(family_id, child_id, member_id, scope, level, expires_at, granted_by)
    values (f, p_child, p_member, p_scope, p_level, p_expires_at, auth.uid());
  end if;
  -- A child must always keep one permanent manager, or nobody could ever change access again.
  if p_scope = 'manage' and not exists (select 1 from public.permission_grants g join public.family_members m on m.id = g.member_id
      where g.child_id = p_child and g.scope = 'manage' and g.level = 'edit' and g.revoked_at is null and g.expires_at is null
        and m.status = 'active' and m.expires_at is null) then raise exception 'last_manager'; end if;
  perform app.audit(f, p_child, case when p_level is null then 'grant.revoked' else 'grant.set' end, p_member::text,
    jsonb_build_object('scope', p_scope, 'level', p_level, 'expires_at', p_expires_at));
end $$;

-- p_grants: [{"child_id":"…","scope":"education","level":"view"}]. The inviter must manage every child named.
create function public.create_invitation(p_family uuid, p_role public.member_role, p_relationship text, p_email text, p_grants jsonb,
  p_member_expires_at timestamptz default null, p_ttl_hours int default 168)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare tok text := encode(extensions.gen_random_bytes(24), 'hex'); i uuid; g jsonb;
begin
  if not app.is_core(p_family) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_role in ('caregiver','pickup') and p_member_expires_at is null then raise exception 'expiry_required'; end if;
  if p_ttl_hours not between 1 and 720 then raise exception 'invalid_ttl'; end if;
  for g in select * from jsonb_array_elements(coalesce(p_grants, '[]')) loop
    if not app.can(p_family, (g->>'child_id')::uuid, 'manage', true) or (g->>'child_id') is null then raise exception 'not_allowed' using errcode = '42501'; end if;
    if g->>'scope' = 'manage' and p_role not in ('parent','guardian') then raise exception 'role_cannot_manage'; end if;
    perform (g->>'scope')::public.access_scope, (g->>'level')::public.access_level;
  end loop;
  insert into public.family_invitations(family_id, token_hash, role, relationship, email, grants, member_expires_at, expires_at, created_by)
  values (p_family, app.hash(tok), p_role, nullif(btrim(p_relationship), ''), lower(nullif(btrim(p_email), '')), coalesce(p_grants, '[]'), p_member_expires_at,
    now() + make_interval(hours => p_ttl_hours), auth.uid()) returning id into i;
  perform app.audit(p_family, null, 'invitation.created', i::text, jsonb_build_object('role', p_role));
  return jsonb_build_object('id', i, 'token', tok);
end $$;

create function public.preview_invitation(p_token text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('family_name', f.name, 'role', i.role, 'relationship', i.relationship,
    'status', case when i.revoked_at is not null then 'revoked' when i.accepted_at is not null then 'used' when i.expires_at <= now() then 'expired' else 'valid' end)
  from public.family_invitations i join public.families f on f.id = i.family_id where i.token_hash = app.hash(p_token) $$;

create function public.accept_invitation(p_token text, p_display_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare i public.family_invitations; m uuid;
begin
  if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into i from public.family_invitations where token_hash = app.hash(p_token) for update;
  if i.id is null then raise exception 'invitation_invalid'; end if;
  if i.revoked_at is not null then raise exception 'invitation_revoked'; end if;
  if i.accepted_at is not null then raise exception 'invitation_used'; end if;
  if i.expires_at <= now() then raise exception 'invitation_expired'; end if;
  if i.email is not null and i.email <> lower(coalesce(auth.jwt()->>'email', '')) then raise exception 'invitation_other_email'; end if;
  if exists (select 1 from public.family_members where family_id = i.family_id and user_id = auth.uid() and status = 'active') then raise exception 'already_member'; end if;
  insert into public.family_members(family_id, user_id, role, relationship, display_name, expires_at)
  values (i.family_id, auth.uid(), i.role, i.relationship, btrim(p_display_name), i.member_expires_at)
  on conflict (family_id, user_id) do update set role = excluded.role, relationship = excluded.relationship,
    display_name = excluded.display_name, expires_at = excluded.expires_at, status = 'active'
  returning id into m;
  update public.permission_grants set revoked_at = now() where member_id = m and revoked_at is null;
  -- Re-check the inviter's authority at acceptance time, not only at creation.
  insert into public.permission_grants(family_id, child_id, member_id, scope, level, expires_at, granted_by)
    select distinct on (g->>'child_id', g->>'scope') i.family_id, (g->>'child_id')::uuid, m, (g->>'scope')::public.access_scope, (g->>'level')::public.access_level, i.member_expires_at, i.created_by
    from jsonb_array_elements(i.grants) g join public.children c on c.id = (g->>'child_id')::uuid and c.family_id = i.family_id
    join public.family_members inviter on inviter.family_id = i.family_id and inviter.user_id = i.created_by
    where app.member_has_access(inviter.id, c.id, 'manage', true);
  update public.family_invitations set accepted_at = now(), accepted_by = auth.uid() where id = i.id;
  perform app.audit(i.family_id, null, 'member.joined', m::text, jsonb_build_object('role', i.role));
  return i.family_id;
end $$;

create function public.revoke_invitation(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  update public.family_invitations set revoked_at = now() where id = p_id and accepted_at is null and revoked_at is null
    and (created_by = auth.uid() or app.my_role(family_id) = 'owner') returning family_id into f;
  if f is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform app.audit(f, null, 'invitation.revoked', p_id::text);
end $$;

create function app.cut_member(m uuid) returns void language sql security definer set search_path = '' as $$
  update public.family_members set status = 'removed' where id = m;
  update public.permission_grants set revoked_at = now() where member_id = m and revoked_at is null $$;

create function public.remove_member(p_member uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t public.family_members;
begin
  select * into t from public.family_members where id = p_member and status <> 'removed';
  if t.id is null then raise exception 'not_found'; end if;
  if t.user_id <> auth.uid() and not (app.my_role(t.family_id) = 'owner' or (t.child_id is not null and app.can(t.family_id, t.child_id, 'manage', true)))
    then raise exception 'not_allowed' using errcode = '42501'; end if;
  if t.role = 'child' and t.user_id = auth.uid() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if t.role = 'owner' then raise exception 'owner_must_transfer'; end if;
  if exists (select 1 from public.permission_grants g where g.member_id = p_member and g.scope = 'manage' and g.revoked_at is null and not exists (
      select 1 from public.permission_grants o join public.family_members om on om.id = o.member_id
      where o.child_id = g.child_id and o.scope = 'manage' and o.revoked_at is null and o.member_id <> p_member and om.status = 'active'))
    then raise exception 'last_manager'; end if;
  perform app.cut_member(p_member);
  perform app.audit(t.family_id, t.child_id, 'member.removed', p_member::text);
end $$;

create function public.transfer_ownership(p_family uuid, p_member uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if app.my_role(p_family) is distinct from 'owner' then raise exception 'not_allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.family_members where id = p_member and family_id = p_family and status = 'active' and expires_at is null and role in ('parent','guardian'))
    then raise exception 'invalid_target'; end if;
  update public.family_members set role = 'parent' where family_id = p_family and role = 'owner';
  update public.family_members set role = 'owner' where id = p_member;
  perform app.audit(p_family, null, 'family.ownership_transferred', p_member::text);
end $$;

-- ---------- supervised child device linking ----------
create function public.create_child_link_code(p_child uuid) returns text language plpgsql security definer set search_path = '' as $$
declare f uuid; code text;
begin
  select family_id into f from public.children where id = p_child;
  if f is null or not app.can(f, p_child, 'manage', true) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.child_link_codes set used_at = now() where child_id = p_child and used_at is null;
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(b, n) % 32, 1), '') into code
    from (select extensions.gen_random_bytes(8) b) r, generate_series(0, 7) n;
  insert into public.child_link_codes(family_id, child_id, code_hash, created_by) values (f, p_child, app.hash(code), auth.uid());
  perform app.audit(f, p_child, 'child_device.code_created');
  return code;
end $$;

create table app.attempts (key text not null, at timestamptz not null default now());
create index on app.attempts(key, at);
create function app.throttle(k text, max_hits int, win interval) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from app.attempts where at < now() - interval '1 day';
  if (select count(*) from app.attempts where key = k and at > now() - win) >= max_hits then raise exception 'rate_limited' using errcode = 'P0001'; end if;
  insert into app.attempts(key) values (k);
end $$;

-- The child device signs in anonymously and exchanges a guardian's short-lived code for a supervised membership.
-- Returns null on a bad code rather than raising, so the failed attempt is committed and counted.
create function public.redeem_child_link_code(p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare k public.child_link_codes; nm text;
begin
  if not coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then raise exception 'child_device_must_be_anonymous'; end if;
  perform app.throttle('link:' || auth.uid(), 5, interval '15 minutes');
  select * into k from public.child_link_codes where code_hash = app.hash(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'))) and used_at is null and expires_at > now() for update;
  if k.id is null then return null; end if;
  select name into nm from public.children where id = k.child_id;
  insert into public.family_members(family_id, user_id, role, display_name, child_id) values (k.family_id, auth.uid(), 'child', nm, k.child_id);
  update public.child_link_codes set used_at = now() where id = k.id;
  update public.profiles set display_name = nm, onboarded_at = now() where user_id = auth.uid();
  perform app.audit(k.family_id, k.child_id, 'child_device.linked');
  return k.child_id;
end $$;

-- ---------- consent ----------
create function public.set_consent(p_purpose text, p_granted boolean, p_family uuid default null, p_child uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_child is not null then
    select family_id into p_family from public.children where id = p_child;
    if not app.can(p_family, p_child, 'manage', true) then raise exception 'not_allowed' using errcode = '42501'; end if;
    update public.consent_records set withdrawn_at = now() where child_id = p_child and purpose = p_purpose and withdrawn_at is null;
  else
    update public.consent_records set withdrawn_at = now() where user_id = auth.uid() and purpose = p_purpose and child_id is null and withdrawn_at is null;
  end if;
  if p_granted then insert into public.consent_records(user_id, family_id, child_id, purpose) values (auth.uid(), p_family, p_child, p_purpose); end if;
  if p_family is not null then perform app.audit(p_family, p_child, case when p_granted then 'consent.granted' else 'consent.withdrawn' end, p_purpose); end if;
end $$;

-- ---------- sessions ----------
create function public.my_sessions() returns table(id uuid, created_at timestamptz, refreshed_at timestamptz, user_agent text, is_current boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at, s.updated_at, left(s.user_agent, 200), s.id::text = auth.jwt()->>'session_id' from auth.sessions s where s.user_id = auth.uid() order by s.updated_at desc $$;
create function public.revoke_session(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin delete from auth.sessions where id = p_id and user_id = auth.uid(); return found; end $$;

alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.billing_events enable row level security;
create policy read on public.plans for select to authenticated, anon using (active);
create policy read on public.subscriptions for select to authenticated using (app.is_core(family_id));
create policy read on public.billing_events for select to authenticated using (app.my_role(family_id) = 'owner');
grant select on public.plans to anon, authenticated;
grant select on public.subscriptions, public.billing_events to authenticated;
grant all on public.plans, public.subscriptions, public.billing_events to service_role;
grant execute on function public.preview_invitation(text) to anon;
