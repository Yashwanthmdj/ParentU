-- ParentOS foundation: tenancy, membership, explicit per-child grants, consent, audit.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Private helper schema. Never exposed through the REST API.
create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;
alter default privileges in schema app revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from public;
-- Supabase grants broad table rights to API roles by default. Every grant here is explicit instead.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

create type public.member_role as enum ('owner','parent','guardian','child','grandparent','caregiver','pickup');
create type public.member_status as enum ('active','suspended','removed');
create type public.access_scope as enum ('profile','education','health','documents','location','expenses','pickup','memories','calendar','messages','manage');
create type public.access_level as enum ('view','edit');

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  avatar_color text not null default 'sage',
  locale text not null default 'en' check (locale in ('en','hi','te')),
  country text not null default 'IN' check (country ~ '^[A-Z]{2}$'),
  timezone text not null default 'Asia/Kolkata',
  theme text not null default 'system' check (theme in ('system','light','dark')),
  dashboard_layout jsonb not null default '["children","schedule","pending","pickup","messages","documents"]',
  quiet_start time, quiet_end time,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  country text not null default 'IN' check (country ~ '^[A-Z]{2}$'),
  currency text not null default 'INR' check (currency in ('INR','USD')),
  timezone text not null default 'Asia/Kolkata',
  location_history_days int not null default 0 check (location_history_days in (0,1,7,30)),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (id, family_id)
);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  household_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  date_of_birth date check (date_of_birth between '1990-01-01' and '2100-01-01'),
  avatar_color text not null default 'apricot',
  hobbies text[] not null default '{}', interests text[] not null default '{}',
  archived_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, family_id),
  foreign key (household_id, family_id) references public.households(id, family_id)
);
create index on public.children(family_id) where archived_at is null;

create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null,
  relationship text check (char_length(relationship) <= 40),   -- label only: never confers access
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  child_id uuid,                                                -- set only for a linked child device
  household_id uuid,
  status public.member_status not null default 'active',
  expires_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (family_id, user_id), unique (id, family_id),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade,
  foreign key (household_id, family_id) references public.households(id, family_id),
  check ((role = 'child') = (child_id is not null))
);
create index on public.family_members(user_id, family_id) where status = 'active';

-- Every access to a child's records is an explicit, scoped, revocable, optionally expiring row.
create table public.permission_grants (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  member_id uuid not null,
  scope public.access_scope not null,
  level public.access_level not null default 'view',
  expires_at timestamptz, revoked_at timestamptz,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.family_members(id, family_id) on delete cascade
);
create unique index permission_grants_one_active on public.permission_grants(child_id, member_id, scope) where revoked_at is null;
create index on public.permission_grants(member_id) where revoked_at is null;

create table public.family_invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  token_hash text not null unique,
  role public.member_role not null check (role not in ('owner','child')),
  relationship text check (char_length(relationship) <= 40),
  email text check (char_length(email) <= 254),
  grants jsonb not null default '[]',
  member_expires_at timestamptz,
  expires_at timestamptz not null default now() + interval '7 days',
  created_by uuid references auth.users(id) on delete set null,
  accepted_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz, revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.family_invitations(family_id);

create table public.child_link_codes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null, child_id uuid not null,
  code_hash text not null unique,
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at timestamptz, created_by uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade
);

create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  family_id uuid references public.families(id) on delete cascade,
  child_id uuid references public.children(id) on delete cascade,
  purpose text not null check (purpose in ('terms','child_data','child_location','ai_processing','analytics')),
  policy_version text not null default 'draft-1',
  granted_at timestamptz not null default now(), withdrawn_at timestamptz
);
create index on public.consent_records(user_id, purpose) where withdrawn_at is null;
create index on public.consent_records(child_id, purpose) where withdrawn_at is null;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  family_id uuid references public.families(id) on delete cascade,
  child_id uuid, actor_id uuid, action text not null, subject text,
  detail jsonb not null default '{}',    -- identifiers and codes only, never record contents
  created_at timestamptz not null default now()
);
create index on public.audit_logs(family_id, created_at desc);

create table public.feature_flags (
  key text primary key, description text not null default '',
  enabled boolean not null default false,
  regions text[] not null default '{}',  -- empty means every region
  updated_at timestamptz not null default now()
);

-- ---------- helpers ----------
create function app.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create function app.member_id(f uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.family_members where family_id = f and user_id = auth.uid()
    and status = 'active' and (expires_at is null or expires_at > now()) $$;

create function app.is_member(f uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select app.member_id(f) is not null $$;

create function app.my_role(f uuid) returns public.member_role language sql stable security definer set search_path = '' as $$
  select role from public.family_members where id = app.member_id(f) $$;

-- Core members run the family. This covers records with no child attached and nothing else.
create function app.is_core(f uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(app.my_role(f) in ('owner','parent','guardian'), false) $$;

create function app.member_has_access(m uuid, c uuid, s public.access_scope, need_edit boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.permission_grants g join public.family_members fm on fm.id = g.member_id
    where g.member_id = m and g.child_id = c and g.scope = s and g.revoked_at is null
      and (g.expires_at is null or g.expires_at > now())
      and fm.status = 'active' and (fm.expires_at is null or fm.expires_at > now())
      and (not need_edit or g.level = 'edit')) $$;

create function app.is_self(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.family_members where child_id = c and user_id = auth.uid()
    and status = 'active' and (expires_at is null or expires_at > now())) $$;

-- The single authorization decision used by every child-scoped policy.
create function app.can(f uuid, c uuid, s public.access_scope, need_edit boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then false
    when c is null then app.is_core(f) or (not need_edit and s = 'calendar' and app.my_role(f) in ('grandparent','child'))
    else app.member_has_access(app.member_id(f), c, s, need_edit)
      or (not need_edit and s in ('profile','education','calendar','pickup') and app.is_self(c))
  end $$;

create function app.flag(k text, region text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled and (cardinality(regions) = 0 or region = any(regions)) from public.feature_flags where key = k), false) $$;

create function app.audit(f uuid, c uuid, a text, subj text default null, d jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs(family_id, child_id, actor_id, action, subject, detail) values (f, c, auth.uid(), a, subj, d) $$;

create function app.hash(t text) returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(t, 'sha256'), 'hex') $$;

create function app.on_auth_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(user_id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'display_name', split_part(coalesce(new.email,''), '@', 1), ''), 80))
  on conflict do nothing;
  return new;
end $$;
create trigger parentos_on_auth_user after insert on auth.users for each row execute function app.on_auth_user();

-- Applies RLS plus the standard scope policy to a table that has (family_id, child_id).
create function app.secure_child_table(t regclass, s public.access_scope) returns void language plpgsql set search_path = '' as $$
begin
  execute format('alter table %s enable row level security', t);
  execute format('create policy read on %s for select to authenticated using (app.can(family_id, child_id, %L))', t, s);
  execute format('create policy add on %s for insert to authenticated with check (app.can(family_id, child_id, %L, true))', t, s);
  execute format('create policy change on %s for update to authenticated using (app.can(family_id, child_id, %L, true)) with check (app.can(family_id, child_id, %L, true))', t, s, s);
  execute format('create policy remove on %s for delete to authenticated using (app.can(family_id, child_id, %L, true))', t, s);
  execute format('grant select, insert, update, delete on %s to authenticated', t);
  execute format('grant all on %s to service_role', t);
  if exists (select 1 from pg_catalog.pg_attribute where attrelid = t and attname = 'updated_at' and not attisdropped) then
    execute format('create trigger touch before update on %s for each row execute function app.touch()', t);
  end if;
end $$;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.households enable row level security;
alter table public.children enable row level security;
alter table public.family_members enable row level security;
alter table public.permission_grants enable row level security;
alter table public.family_invitations enable row level security;
alter table public.child_link_codes enable row level security;
alter table public.consent_records enable row level security;
alter table public.audit_logs enable row level security;
alter table public.feature_flags enable row level security;

create policy own on public.profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy read on public.families for select to authenticated using (app.is_member(id));
create policy change on public.families for update to authenticated using (app.is_core(id)) with check (app.is_core(id));
create policy read on public.households for select to authenticated using (app.is_core(family_id));
create policy write on public.households for all to authenticated using (app.is_core(family_id)) with check (app.is_core(family_id));
create policy read on public.children for select to authenticated using (app.can(family_id, id, 'profile'));
create policy change on public.children for update to authenticated using (app.can(family_id, id, 'profile', true)) with check (app.can(family_id, id, 'profile', true));
create policy remove on public.children for delete to authenticated using (app.can(family_id, id, 'manage', true));
create policy read on public.family_members for select to authenticated using (app.is_member(family_id));
create policy read on public.permission_grants for select to authenticated
  using (member_id = app.member_id(family_id) or app.can(family_id, child_id, 'manage'));
create policy read on public.family_invitations for select to authenticated using (created_by = auth.uid() or app.my_role(family_id) = 'owner');
create policy read on public.consent_records for select to authenticated using (user_id = auth.uid());
create policy read on public.audit_logs for select to authenticated
  using (case when child_id is null then app.my_role(family_id) = 'owner' else app.can(family_id, child_id, 'manage') end);
create policy read on public.feature_flags for select to authenticated using (true);

grant select, update on public.profiles to authenticated;
grant select on public.families, public.children, public.family_members, public.permission_grants, public.consent_records, public.audit_logs, public.feature_flags to authenticated;
grant update (name, currency, timezone, location_history_days) on public.families to authenticated;
grant select, insert, update, delete on public.households to authenticated;
grant update (name, date_of_birth, avatar_color, hobbies, interests, household_id, archived_at), delete on public.children to authenticated;
-- token_hash is deliberately not readable.
grant select (id, family_id, role, relationship, email, grants, member_expires_at, expires_at, created_by, accepted_at, revoked_at, created_at) on public.family_invitations to authenticated;
grant all on all tables in schema public to service_role;

create trigger touch before update on public.profiles for each row execute function app.touch();
create trigger touch before update on public.families for each row execute function app.touch();
create trigger touch before update on public.children for each row execute function app.touch();
create trigger touch before update on public.family_members for each row execute function app.touch();

insert into public.feature_flags(key, description, enabled) values
 ('child_location','Location sharing from a child-linked device. Off until legal review clears a region.', false),
 ('location_history','Retaining location history. Off until legal review clears a region.', false),
 ('ai_external','Sending user-approved content to an external AI provider.', false),
 ('google_sign_in','Google OAuth is configured.', false),
 ('apple_sign_in','Apple OAuth is configured.', false),
 ('phone_otp','An SMS provider is configured.', false);
