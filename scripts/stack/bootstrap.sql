-- LOCAL ONLY. Recreates the roles and schemas a Supabase project provides, so migrations run unchanged against a plain Postgres cluster.
create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit password 'local'; grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login noinherit createrole password 'local'; create role supabase_storage_admin nologin noinherit;
create schema auth authorization supabase_auth_admin; grant usage on schema auth to anon, authenticated, service_role;
alter role supabase_auth_admin set search_path = 'auth';
grant usage on schema public to anon, authenticated, service_role; grant create on database postgres to supabase_auth_admin;
create schema storage; grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text not null unique, public boolean default false, file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now());
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text not null, owner_id text, metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now(), unique (bucket_id, name));
alter table storage.objects enable row level security; alter table storage.buckets enable row level security;
grant all on storage.objects, storage.buckets to service_role; grant select, insert, update, delete on storage.objects to authenticated, anon;
create schema local_dev; create table local_dev.migrations (name text primary key, applied_at timestamptz default now());
-- The same limits a hosted Supabase project sets.
alter role anon set statement_timeout = '3s'; alter role authenticated set statement_timeout = '8s';
