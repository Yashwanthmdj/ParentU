-- The only database the public website needs before launch: sign-ups and contact messages.
-- It holds no family data. Run it once in the SQL editor of a NEW, empty Supabase project made for the launch site.
-- The full product uses supabase/migrations instead, in its own project.
begin;
create table public.waitlist_signups (email text primary key check (char_length(email) <= 254), country text check (char_length(country) <= 10), created_at timestamptz not null default now());
create table public.contact_messages (id bigint generated always as identity primary key, email text not null, subject text not null check (char_length(subject) <= 200), body text not null check (char_length(body) <= 5000), created_at timestamptz not null default now());
create table public.form_attempts (key text not null, at timestamptz not null default now());
create index on public.form_attempts(key, at);
-- Security on with no policies: visitors can read and write nothing directly. You see the rows in the dashboard.
alter table public.waitlist_signups enable row level security;
alter table public.contact_messages enable row level security;
alter table public.form_attempts enable row level security;
revoke all on public.waitlist_signups, public.contact_messages, public.form_attempts from public, anon, authenticated;

-- Same name and inputs as the full product, so the website code does not change later.
create function public.submit_public_form(p_kind text, p_email text, p_client text, p_subject text default null, p_body text default null, p_country text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 254 then raise exception 'invalid_email'; end if;
  delete from public.form_attempts where at < now() - interval '1 day';
  if (select count(*) from public.form_attempts where key = left(p_client, 64) and at > now() - interval '1 hour') >= 5
    or (select count(*) from public.form_attempts where at > now() - interval '1 hour') >= 500 then raise exception 'rate_limited'; end if;
  insert into public.form_attempts(key) values (left(coalesce(p_client, ''), 64));
  if p_kind = 'waitlist' then insert into public.waitlist_signups(email, country) values (lower(p_email), p_country) on conflict do nothing;
  elsif p_kind = 'contact' then insert into public.contact_messages(email, subject, body) values (lower(p_email), p_subject, p_body);
  else raise exception 'invalid_kind'; end if;
end $$;
revoke execute on function public.submit_public_form(text, text, text, text, text, text) from public, authenticated;
grant execute on function public.submit_public_form(text, text, text, text, text, text) to anon;
commit;
