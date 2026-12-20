-- Notifications, messaging, pickup, location, check-ins and SOS.
create table public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, family_id uuid references public.families(id) on delete cascade,
  category text not null check (category in ('safety','location','education','health','expenses','documents','messages','pickup','tasks','subscription','security')),
  -- A translation key plus non-sensitive parameters. Never health details, coordinates, document contents or message text.
  template text not null, params jsonb not null default '{}', link text, dedupe_key text not null, occurrences int not null default 1,
  read_at timestamptz, created_at timestamptz not null default now(), unique (user_id, dedupe_key));
create index on public.notifications(user_id, created_at desc);
create table public.notification_preferences (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, category text not null, push boolean not null default true, in_app boolean not null default true, primary key (user_id, category));
create table public.push_tokens (
  token text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, platform text not null check (platform in ('ios','android','web')),
  disabled_at timestamptz, updated_at timestamptz not null default now());
create index on public.push_tokens(user_id) where disabled_at is null;
create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(), notification_id uuid not null references public.notifications(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','sending','sent','failed','no_device')), attempts int not null default 0, last_error text,
  next_attempt_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index on public.notification_deliveries(next_attempt_at) where status in ('queued','sending');

create function app.after_quiet_hours(u uuid) returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare p public.profiles; l timestamp; inside boolean; e timestamp;
begin
  select * into p from public.profiles where user_id = u;
  if p.quiet_start is null or p.quiet_end is null or p.quiet_start = p.quiet_end then return now(); end if;
  l := now() at time zone p.timezone;
  inside := case when p.quiet_start < p.quiet_end then l::time >= p.quiet_start and l::time < p.quiet_end else l::time >= p.quiet_start or l::time < p.quiet_end end;
  if not inside then return now(); end if;
  e := l::date + p.quiet_end; if e <= l then e := e + interval '1 day'; end if;
  return e at time zone p.timezone;
end $$;

create function app.notify(u uuid, f uuid, cat text, tpl text, par jsonb, lnk text, dedupe text, collapse boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare n uuid; pref public.notification_preferences;
begin
  select * into pref from public.notification_preferences where user_id = u and category = cat;
  if cat not in ('safety','security') and coalesce(not pref.in_app, false) then return null; end if;
  if collapse then
    insert into public.notifications(user_id, family_id, category, template, params, link, dedupe_key) values (u, f, cat, tpl, par, lnk, dedupe)
    on conflict (user_id, dedupe_key) do update set occurrences = case when public.notifications.read_at is null then public.notifications.occurrences + 1 else 1 end,
      params = excluded.params, read_at = null, created_at = now() returning id into n;
  else
    insert into public.notifications(user_id, family_id, category, template, params, link, dedupe_key) values (u, f, cat, tpl, par, lnk, dedupe) on conflict do nothing returning id into n;
  end if;
  if n is null then return null; end if;
  if cat in ('safety','security') or coalesce(pref.push, true) then
    insert into public.notification_deliveries(notification_id, status, next_attempt_at) values (n,
      case when exists (select 1 from public.push_tokens where user_id = u and disabled_at is null) then 'queued' else 'no_device' end,
      case when cat in ('safety','security') then now() else app.after_quiet_hours(u) end);
  end if;
  return n;
end $$;

-- Tells everyone who may see this scope for this child, except the person who acted.
create function app.notify_child_scope(c uuid, s public.access_scope, cat text, tpl text, par jsonb, lnk text, dedupe text) returns void
language sql security definer set search_path = '' as $$
  select app.notify(m.user_id, m.family_id, cat, tpl, par, lnk, dedupe) from public.family_members m join public.children ch on ch.family_id = m.family_id
  where ch.id = c and m.user_id is distinct from auth.uid() and app.member_has_access(m.id, c, s) $$;

-- ---------- messaging ----------
create table public.conversations (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, kind text not null check (kind in ('direct','group')),
  title text check (char_length(title) <= 80), direct_key text, last_message_at timestamptz not null default now(), created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  unique (id, family_id), unique (family_id, direct_key));
create table public.conversation_members (
  conversation_id uuid not null, family_id uuid not null, member_id uuid not null, last_read_at timestamptz not null default now(), last_delivered_at timestamptz not null default now(), muted_until timestamptz,
  primary key (conversation_id, member_id), foreign key (conversation_id, family_id) references public.conversations(id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.family_members(id, family_id) on delete cascade);
create index on public.conversation_members(member_id);
create table public.messages (
  id uuid primary key,                       -- generated on the device, so a retried send cannot create a duplicate
  conversation_id uuid not null, family_id uuid not null, sender_id uuid not null, kind text not null default 'text' check (kind in ('text','voice','photo','document','quick')),
  body text check (char_length(body) <= 4000), attachment_path text, attachment_mime text, attachment_name text, duration_ms int, reply_to uuid references public.messages(id) on delete set null,
  pinned_at timestamptz, deleted_at timestamptz, created_at timestamptz not null default now(),
  check (deleted_at is not null or body is not null or attachment_path is not null),
  foreign key (conversation_id, family_id) references public.conversations(id, family_id) on delete cascade,
  foreign key (sender_id, family_id) references public.family_members(id, family_id) on delete cascade);
create index on public.messages(conversation_id, created_at desc, id);
create index messages_search on public.messages using gin (body extensions.gin_trgm_ops);
create table public.reactions (
  message_id uuid not null references public.messages(id) on delete cascade, member_id uuid not null references public.family_members(id) on delete cascade,
  emoji text not null check (emoji in ('heart','thumbs_up','laugh','wow','sad','thanks')), created_at timestamptz not null default now(), primary key (message_id, member_id));

-- Re-evaluated on every read: losing the messages scope for a child ends access to conversations with that child at once.
create function app.in_conversation(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members me where me.conversation_id = c and me.member_id = app.member_id(me.family_id)
    and not exists (select 1 from public.conversation_members o join public.family_members ofm on ofm.id = o.member_id
      where o.conversation_id = c and ofm.role = 'child' and ofm.status = 'active' and o.member_id <> me.member_id
        and not app.member_has_access(me.member_id, ofm.child_id, 'messages'))) $$;

create function public.start_conversation(p_family uuid, p_members uuid[], p_title text default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := app.member_id(p_family); ids uuid[]; k text; c uuid; ch record;
begin
  if me is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select array_agg(distinct x order by x) into ids from unnest(p_members || me) x;
  if cardinality(ids) < 2 or cardinality(ids) > 50 then raise exception 'invalid_members'; end if;
  if (select count(*) from public.family_members where id = any(ids) and family_id = p_family and status = 'active') <> cardinality(ids) then raise exception 'invalid_members'; end if;
  for ch in select id, child_id from public.family_members where id = any(ids) and role = 'child' loop
    if exists (select 1 from unnest(ids) o where o <> ch.id and not app.member_has_access(o, ch.child_id, 'messages')) then raise exception 'child_contact_not_authorised'; end if;
    if cardinality(ids) > 2 and ch.id = me then raise exception 'not_allowed' using errcode = '42501'; end if;  -- children do not create groups
  end loop;
  if cardinality(ids) = 2 and p_title is null then
    k := ids[1] || ':' || ids[2];
    insert into public.conversations(family_id, kind, direct_key) values (p_family, 'direct', k) on conflict (family_id, direct_key) do nothing returning id into c;
    if c is null then return (select id from public.conversations where family_id = p_family and direct_key = k); end if;
  else insert into public.conversations(family_id, kind, title) values (p_family, 'group', coalesce(nullif(btrim(p_title), ''), 'Family')) returning id into c; end if;
  insert into public.conversation_members(conversation_id, family_id, member_id) select c, p_family, x from unnest(ids) x;
  return c;
end $$;

create function public.message_action(p_message uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_message;
  if m.id is null or not app.in_conversation(m.conversation_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_action = 'delete' then
    if m.sender_id is distinct from app.member_id(m.family_id) then raise exception 'not_allowed' using errcode = '42501'; end if;
    update public.messages set deleted_at = now(), body = null, attachment_path = null, attachment_name = null, pinned_at = null where id = p_message;
  elsif p_action = 'pin' then update public.messages set pinned_at = now() where id = p_message and deleted_at is null;
  elsif p_action = 'unpin' then update public.messages set pinned_at = null where id = p_message;
  else raise exception 'invalid_action'; end if;
end $$;

create function public.mark_conversation(p_conversation uuid, p_read boolean) returns void language sql security definer set search_path = '' as $$
  update public.conversation_members set last_delivered_at = now(), last_read_at = case when p_read then now() else last_read_at end
  where conversation_id = p_conversation and member_id = app.member_id(family_id);
  update public.notifications set read_at = now() where p_read and user_id = auth.uid() and dedupe_key = 'conv:' || p_conversation and read_at is null $$;
create function public.mute_conversation(p_conversation uuid, p_until timestamptz) returns void language sql security definer set search_path = '' as $$
  update public.conversation_members set muted_until = p_until where conversation_id = p_conversation and member_id = app.member_id(family_id) $$;

create function public.conversation_list(p_family uuid) returns table(id uuid, kind text, title text, member_ids uuid[], last_message_at timestamptz, last_kind text, last_body text, last_sender uuid, unread bigint, muted_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.kind, c.title, (select array_agg(x.member_id) from public.conversation_members x where x.conversation_id = c.id), c.last_message_at, lm.kind, left(lm.body, 120), lm.sender_id,
    (select count(*) from public.messages m where m.conversation_id = c.id and m.created_at > me.last_read_at and m.sender_id <> me.member_id and m.deleted_at is null), me.muted_until
  from public.conversation_members me join public.conversations c on c.id = me.conversation_id
  left join lateral (select m.kind, m.body, m.sender_id from public.messages m where m.conversation_id = c.id and m.deleted_at is null order by m.created_at desc limit 1) lm on true
  where me.member_id = app.member_id(p_family) and app.in_conversation(c.id) order by c.last_message_at desc $$;

create function app.on_message() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  perform app.notify(fm.user_id, new.family_id, 'messages', 'message.new', jsonb_build_object('sender', (select display_name from public.family_members where id = new.sender_id)), '/messages/' || new.conversation_id, 'conv:' || new.conversation_id, true)
  from public.conversation_members cm join public.family_members fm on fm.id = cm.member_id
  where cm.conversation_id = new.conversation_id and cm.member_id <> new.sender_id and fm.status = 'active' and (cm.muted_until is null or cm.muted_until < now());
  return new;
end $$;
create trigger notify after insert on public.messages for each row execute function app.on_message();
-- Server time orders messages, so a wrong device clock cannot reorder a conversation.
create function app.server_time() returns trigger language plpgsql set search_path = '' as $$ begin new.created_at := now(); new.pinned_at := null; new.deleted_at := null; return new; end $$;
create trigger server_time before insert on public.messages for each row when (current_user = 'authenticated') execute function app.server_time();

alter table public.conversations enable row level security; alter table public.conversation_members enable row level security;
alter table public.messages enable row level security; alter table public.reactions enable row level security;
create policy read on public.conversations for select to authenticated using (app.in_conversation(id));
create policy read on public.conversation_members for select to authenticated using (app.in_conversation(conversation_id));
create policy read on public.messages for select to authenticated using (app.in_conversation(conversation_id));
create policy send on public.messages for insert to authenticated with check (sender_id = app.member_id(family_id) and app.in_conversation(conversation_id)
  and (attachment_path is null or attachment_path like family_id || '/msg/' || conversation_id || '/%'));
create policy read on public.reactions for select to authenticated using (exists (select 1 from public.messages m where m.id = message_id));
create policy write on public.reactions for all to authenticated using (exists (select 1 from public.messages m where m.id = message_id and member_id = app.member_id(m.family_id)))
  with check (exists (select 1 from public.messages m where m.id = message_id and member_id = app.member_id(m.family_id)));
grant select on public.conversations, public.conversation_members to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, update, delete on public.reactions to authenticated;

-- ---------- pickup ----------
create type public.pickup_status as enum ('pending','accepted','declined','reassigned','on_the_way','arrived','confirmed','completed','cancelled','expired');
create table public.pickup_requests (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null, requested_by uuid not null, assignee_id uuid not null,
  window_start timestamptz not null, window_end timestamptz not null, place text not null check (char_length(place) between 1 and 120), notes text check (char_length(notes) <= 1000),
  status public.pickup_status not null default 'pending', late_minutes int, series_id uuid, version int not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (window_end > window_start and window_end <= window_start + interval '12 hours'),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade,
  foreign key (requested_by, family_id) references public.family_members(id, family_id), foreign key (assignee_id, family_id) references public.family_members(id, family_id),
  -- The database itself refuses two live pickups for one child at overlapping times.
  constraint pickup_conflict exclude using gist (child_id with =, tstzrange(window_start, window_end) with &&) where (status in ('pending','accepted','reassigned','on_the_way','arrived','confirmed')));
create index on public.pickup_requests(family_id, window_start);
create table public.pickup_events (
  id bigint generated always as identity primary key, pickup_id uuid not null references public.pickup_requests(id) on delete cascade, actor_id uuid, action text not null,
  from_status public.pickup_status, to_status public.pickup_status not null, detail jsonb not null default '{}', created_at timestamptz not null default now());
create index on public.pickup_events(pickup_id, id);
alter table public.pickup_requests enable row level security; alter table public.pickup_events enable row level security;
create policy read on public.pickup_requests for select to authenticated using (app.can(family_id, child_id, 'pickup'));
create policy read on public.pickup_events for select to authenticated using (exists (select 1 from public.pickup_requests p where p.id = pickup_id));
grant select on public.pickup_requests, public.pickup_events to authenticated;

create function app.eligible_pickup(m uuid, c uuid, at timestamptz) returns boolean language sql stable security definer set search_path = '' as $$
  select app.member_has_access(m, c, 'pickup') and exists (select 1 from public.family_members fm join public.permission_grants g on g.member_id = fm.id and g.child_id = c and g.scope = 'pickup' and g.revoked_at is null
    where fm.id = m and fm.role <> 'child' and (fm.expires_at is null or fm.expires_at > at) and (g.expires_at is null or g.expires_at > at)) $$;

create function public.create_pickups(p_child uuid, p_assignee uuid, p_starts timestamptz[], p_minutes int, p_place text, p_notes text default null) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare f uuid; me uuid; s timestamptz; ser uuid := case when cardinality(p_starts) > 1 then gen_random_uuid() end; r uuid; out uuid[] := '{}'; mine boolean;
begin
  select family_id into f from public.children where id = p_child;
  if f is null or not app.can(f, p_child, 'pickup', true) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if cardinality(p_starts) not between 1 and 60 then raise exception 'invalid_count'; end if;
  if cardinality(p_starts) > 1 and not 'advanced_pickup' = any((app.plan(f)).features) then raise exception 'premium_required'; end if;
  me := app.member_id(f); mine := me = p_assignee;
  foreach s in array p_starts loop
    if s < now() - interval '15 minutes' then raise exception 'in_past'; end if;
    if not app.eligible_pickup(p_assignee, p_child, s) then raise exception 'assignee_not_authorised'; end if;
    begin
      insert into public.pickup_requests(family_id, child_id, requested_by, assignee_id, window_start, window_end, place, notes, status, series_id)
      values (f, p_child, me, p_assignee, s, s + make_interval(mins => p_minutes), p_place, p_notes, case when mine then 'accepted'::public.pickup_status else 'pending' end, ser) returning id into r;
    exception when exclusion_violation then raise exception 'pickup_conflict'; end;
    insert into public.pickup_events(pickup_id, actor_id, action, to_status) values (r, me, 'create', case when mine then 'accepted'::public.pickup_status else 'pending' end);
    out := out || r;
  end loop;
  perform app.notify_child_scope(p_child, 'pickup', 'pickup', case when mine then 'pickup.accepted' else 'pickup.requested' end,
    jsonb_build_object('child', (select name from public.children where id = p_child), 'member', (select display_name from public.family_members where id = p_assignee)), '/pickup/' || out[1], 'pickup:' || out[1] || ':1');
  return out;
end $$;

create function public.pickup_transition(p_id uuid, p_action text, p_version int, p_assignee uuid default null, p_late int default null) returns public.pickup_requests
language plpgsql security definer set search_path = '' as $$
declare p public.pickup_requests; me uuid; mine boolean; editor boolean; nxt public.pickup_status; was public.pickup_status;
begin
  select * into p from public.pickup_requests where id = p_id for update;
  if p.id is null or not app.can(p.family_id, p.child_id, 'pickup') then raise exception 'not_allowed' using errcode = '42501'; end if;
  me := app.member_id(p.family_id); mine := me is not null and me = p.assignee_id; editor := app.can(p.family_id, p.child_id, 'pickup', true);
  if p.version <> p_version then raise exception 'stale_version'; end if;
  was := p.status;
  if was in ('pending','reassigned','accepted') and p.window_end < now() - interval '2 hours' then raise exception 'pickup_expired'; end if;
  nxt := case
    when p_action = 'accept'   and mine and was in ('pending','reassigned') then 'accepted'
    when p_action = 'decline'  and mine and was in ('pending','reassigned','accepted') then 'declined'
    when p_action = 'start'    and mine and was = 'accepted' then 'on_the_way'
    when p_action = 'arrive'   and mine and was in ('accepted','on_the_way') then 'arrived'
    when p_action = 'confirm'  and mine and was = 'arrived' then 'confirmed'
    when p_action = 'complete' and (mine or editor) and was = 'confirmed' then 'completed'
    when p_action = 'cancel'   and editor and was in ('pending','reassigned','accepted','declined','on_the_way','arrived') then 'cancelled'
    when p_action = 'reassign' and editor and was in ('pending','reassigned','accepted','declined','on_the_way') then 'reassigned'
    when p_action = 'late'     and mine and was in ('accepted','on_the_way') then was end;
  if nxt is null then raise exception 'invalid_transition' using detail = was || ' → ' || p_action; end if;
  if p_action = 'reassign' and (p_assignee is null or p_assignee = p.assignee_id or not app.eligible_pickup(p_assignee, p.child_id, p.window_start)) then raise exception 'assignee_not_authorised'; end if;
  if p_action = 'late' and coalesce(p_late, 0) not between 1 and 240 then raise exception 'invalid_minutes'; end if;
  begin
    update public.pickup_requests set status = case when p_action = 'reassign' and p_assignee = me then 'accepted' else nxt end,
      assignee_id = case when p_action = 'reassign' then p_assignee else assignee_id end,
      late_minutes = case when p_action = 'late' then p_late when p_action = 'reassign' then null else late_minutes end, version = version + 1, updated_at = now() where id = p_id returning * into p;
  exception when exclusion_violation then raise exception 'pickup_conflict'; end;
  insert into public.pickup_events(pickup_id, actor_id, action, from_status, to_status, detail) values (p_id, me, p_action, was, p.status, jsonb_strip_nulls(jsonb_build_object('late', p_late, 'assignee', p_assignee)));
  perform app.notify_child_scope(p.child_id, 'pickup', 'pickup', 'pickup.' || case when p_action = 'late' then 'late' else p.status::text end,
    jsonb_build_object('child', (select name from public.children where id = p.child_id), 'member', (select display_name from public.family_members where id = p.assignee_id), 'minutes', p_late), '/pickup/' || p_id, 'pickup:' || p_id || ':' || p.version);
  return p;
end $$;

-- ---------- location ----------
create table public.saved_places (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, name text not null check (char_length(name) between 1 and 60),
  kind text not null default 'custom' check (kind in ('home','school','tuition','office','custom')), lat double precision not null check (lat between -90 and 90), lng double precision not null check (lng between -180 and 180),
  radius_m int not null default 150 check (radius_m between 100 and 2000), notify boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (id, family_id));
create table public.location_shares (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, member_id uuid not null, viewer_id uuid not null, label text check (char_length(label) <= 60),
  expires_at timestamptz, revoked_at timestamptz, created_by uuid default auth.uid(), created_at timestamptz not null default now(), check (member_id <> viewer_id),
  foreign key (member_id, family_id) references public.family_members(id, family_id) on delete cascade, foreign key (viewer_id, family_id) references public.family_members(id, family_id) on delete cascade);
create unique index on public.location_shares(member_id, viewer_id) where revoked_at is null;
create table public.latest_locations (
  member_id uuid primary key, family_id uuid not null, lat double precision not null, lng double precision not null, accuracy_m real not null, battery int check (battery between 0 and 100),
  recorded_at timestamptz not null, received_at timestamptz not null default now(), foreign key (member_id, family_id) references public.family_members(id, family_id) on delete cascade);
create table public.location_history (
  id bigint generated always as identity primary key, member_id uuid not null, family_id uuid not null, lat double precision not null, lng double precision not null, accuracy_m real not null, recorded_at timestamptz not null,
  unique (member_id, recorded_at), foreign key (member_id, family_id) references public.family_members(id, family_id) on delete cascade);
create table app.geofence_states (member_id uuid not null references public.family_members(id) on delete cascade, place_id uuid not null references public.saved_places(id) on delete cascade, inside boolean not null, changed_at timestamptz not null, primary key (member_id, place_id));
create table public.geofence_events (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, member_id uuid not null, place_id uuid not null, kind text not null check (kind in ('arrived','left')), occurred_at timestamptz not null, created_at timestamptz not null default now(),
  foreign key (member_id, family_id) references public.family_members(id, family_id) on delete cascade, foreign key (place_id, family_id) references public.saved_places(id, family_id) on delete cascade);
create index on public.geofence_events(family_id, occurred_at desc);
create index on public.geofence_events(member_id, place_id, occurred_at desc);

-- Viewing needs a live share and, for a child, the location scope, current guardian consent and a cleared region.
create function app.can_locate(target uuid, viewer uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.location_shares s join public.family_members t on t.id = s.member_id join public.family_members v on v.id = s.viewer_id join public.families f on f.id = s.family_id
    where s.member_id = target and s.viewer_id = viewer and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
      and t.status = 'active' and v.status = 'active' and (v.expires_at is null or v.expires_at > now())
      and (t.role <> 'child' or (app.member_has_access(viewer, t.child_id, 'location') and app.flag('child_location', f.country)
        and exists (select 1 from public.consent_records c where c.child_id = t.child_id and c.purpose = 'child_location' and c.withdrawn_at is null)))) $$;

create function public.share_location(p_member uuid, p_viewers uuid[], p_expires_at timestamptz default null, p_label text default null) returns int language plpgsql security definer set search_path = '' as $$
declare t public.family_members; n int; region text;
begin
  select * into t from public.family_members where id = p_member and status = 'active';
  if t.id is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if t.role = 'child' then
    if not app.can(t.family_id, t.child_id, 'manage', true) then raise exception 'not_allowed' using errcode = '42501'; end if;
    select country into region from public.families where id = t.family_id;
    if not app.flag('child_location', region) then raise exception 'region_not_enabled'; end if;
    if not exists (select 1 from public.consent_records where child_id = t.child_id and purpose = 'child_location' and withdrawn_at is null) then raise exception 'consent_required'; end if;
    if exists (select 1 from unnest(p_viewers) v where not app.member_has_access(v, t.child_id, 'location')) then raise exception 'viewer_not_authorised'; end if;
  elsif t.user_id <> auth.uid() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_expires_at <= now() then raise exception 'invalid_expiry'; end if;
  update public.location_shares set revoked_at = now() where member_id = p_member and viewer_id = any(p_viewers) and revoked_at is null;
  insert into public.location_shares(family_id, member_id, viewer_id, expires_at, label) select t.family_id, p_member, m.id, p_expires_at, p_label
    from public.family_members m where m.id = any(p_viewers) and m.family_id = t.family_id and m.status = 'active' and m.id <> p_member;
  get diagnostics n = row_count;
  perform app.audit(t.family_id, t.child_id, 'location.shared', p_member::text, jsonb_build_object('viewers', n, 'expires_at', p_expires_at));
  return n;
end $$;

-- Stopping is always allowed for an adult's own device and for a child's manager. The last position is erased once nobody may see it.
create function public.stop_sharing(p_member uuid, p_viewer uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare t public.family_members;
begin
  select * into t from public.family_members where id = p_member;
  if t.id is null or not (case when t.role = 'child' then app.can(t.family_id, t.child_id, 'manage', true) else t.user_id = auth.uid() end) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.location_shares set revoked_at = now() where member_id = p_member and revoked_at is null and (p_viewer is null or viewer_id = p_viewer);
  if not exists (select 1 from public.location_shares where member_id = p_member and revoked_at is null) then
    delete from public.latest_locations where member_id = p_member; delete from app.geofence_states where member_id = p_member; end if;
  perform app.audit(t.family_id, t.child_id, 'location.stopped', p_member::text);
end $$;

create function app.distance_m(a1 double precision, o1 double precision, a2 double precision, o2 double precision) returns double precision language sql immutable set search_path = '' as $$
  select 12742000 * asin(least(1, sqrt(sin(radians(a2 - a1) / 2) ^ 2 + cos(radians(a1)) * cos(radians(a2)) * sin(radians(o2 - o1) / 2) ^ 2))) $$;

-- Returns how many people can currently see the device. At 0 the app stops sampling.
create function public.report_location(p_lat double precision, p_lng double precision, p_accuracy real, p_battery int, p_recorded_at timestamptz) returns int language plpgsql security definer set search_path = '' as $$
declare m record; pl record; st app.geofence_states; d double precision; total int := 0; n int; at timestamptz := least(p_recorded_at, now()); v record; now_inside boolean;
begin
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 or p_accuracy < 0 then raise exception 'invalid_location'; end if;
  for m in select fm.*, f.country, f.location_history_days hist from public.family_members fm join public.families f on f.id = fm.family_id where fm.user_id = auth.uid() and fm.status = 'active' and (fm.expires_at is null or fm.expires_at > now()) loop
    select count(*) into n from public.location_shares s where s.member_id = m.id and app.can_locate(m.id, s.viewer_id) and s.revoked_at is null;
    if n = 0 then delete from public.latest_locations where member_id = m.id; continue; end if;
    total := total + n;
    insert into public.latest_locations(member_id, family_id, lat, lng, accuracy_m, battery, recorded_at) values (m.id, m.family_id, p_lat, p_lng, p_accuracy, p_battery, at)
      on conflict (member_id) do update set lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m, battery = excluded.battery, recorded_at = excluded.recorded_at, received_at = now()
      where public.latest_locations.recorded_at < excluded.recorded_at;
    if not found then continue; end if;   -- out-of-order point from an offline queue
    if m.hist > 0 and app.flag('location_history', m.country) then
      insert into public.location_history(member_id, family_id, lat, lng, accuracy_m, recorded_at) values (m.id, m.family_id, p_lat, p_lng, p_accuracy, at) on conflict do nothing; end if;
    if at < now() - interval '15 minutes' then continue; end if;   -- never announce an old arrival as if it just happened
    for pl in select * from public.saved_places where family_id = m.family_id and notify loop
      if p_accuracy > greatest(pl.radius_m, 100) then continue; end if;
      d := app.distance_m(p_lat, p_lng, pl.lat, pl.lng);
      select * into st from app.geofence_states where member_id = m.id and place_id = pl.id for update;
      now_inside := case when d <= pl.radius_m then true when d > pl.radius_m * 1.2 + p_accuracy then false else st.inside end;   -- the band between keeps the previous state
      if now_inside is null then continue; end if;
      if st.member_id is null then
        insert into app.geofence_states values (m.id, pl.id, now_inside, at) on conflict do nothing; if not found or not now_inside then continue; end if;
      elsif st.inside = now_inside then continue;
      else
        update app.geofence_states g set inside = now_inside, changed_at = at where g.member_id = m.id and g.place_id = pl.id;
        -- Repeats of the same event are dropped. A first real arrival never is, however soon after sharing began.
        if exists (select 1 from public.geofence_events ge where ge.member_id = m.id and ge.place_id = pl.id and ge.occurred_at > at - interval '10 minutes'
          and ge.kind = case when now_inside then 'arrived' else 'left' end) then continue; end if;
      end if;
      insert into public.geofence_events(family_id, member_id, place_id, kind, occurred_at) values (m.family_id, m.id, pl.id, case when now_inside then 'arrived' else 'left' end, at);
      for v in select fm.user_id from public.location_shares s join public.family_members fm on fm.id = s.viewer_id where s.member_id = m.id and s.revoked_at is null and app.can_locate(m.id, s.viewer_id) loop
        perform app.notify(v.user_id, m.family_id, 'location', case when now_inside then 'location.arrived' else 'location.left' end, jsonb_build_object('member', m.display_name, 'place', pl.name), '/map', 'geo:' || m.id || ':' || pl.id || ':' || extract(epoch from at)::bigint);
      end loop;
    end loop;
    if p_battery < 15 then
      for v in select fm.user_id from public.location_shares s join public.family_members fm on fm.id = s.viewer_id where s.member_id = m.id and s.revoked_at is null and app.can_locate(m.id, s.viewer_id) loop
        perform app.notify(v.user_id, m.family_id, 'location', 'location.low_battery', jsonb_build_object('member', m.display_name), '/map', 'bat:' || m.id || ':' || floor(extract(epoch from now()) / 21600)); end loop;
    end if;
  end loop;
  return total;
end $$;

alter table public.saved_places enable row level security; alter table public.location_shares enable row level security; alter table public.latest_locations enable row level security;
alter table public.location_history enable row level security; alter table public.geofence_events enable row level security;
create policy core on public.saved_places for all to authenticated using (app.is_core(family_id)) with check (app.is_core(family_id));
create policy read on public.location_shares for select to authenticated using (member_id = app.member_id(family_id) or viewer_id = app.member_id(family_id)
  or exists (select 1 from public.family_members t where t.id = location_shares.member_id and t.child_id is not null and app.can(t.family_id, t.child_id, 'manage')));
create policy read on public.latest_locations for select to authenticated using (member_id = app.member_id(family_id) or app.can_locate(member_id, app.member_id(family_id)));
create policy read on public.location_history for select to authenticated using (member_id = app.member_id(family_id) or app.can_locate(member_id, app.member_id(family_id)));
create policy read on public.geofence_events for select to authenticated using (member_id = app.member_id(family_id) or app.can_locate(member_id, app.member_id(family_id)));
grant select, insert, update, delete on public.saved_places to authenticated;
grant select on public.location_shares, public.latest_locations, public.location_history, public.geofence_events to authenticated;

-- ---------- check-ins ----------
create table public.check_ins (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, member_id uuid not null, child_id uuid, code text not null check (code in ('reached_home','reached_school','boarded_bus','at_tuition','ok')),
  created_at timestamptz not null default now(), foreign key (member_id, family_id) references public.family_members(id, family_id) on delete cascade);
create index on public.check_ins(family_id, created_at desc);
alter table public.check_ins enable row level security;
create policy read on public.check_ins for select to authenticated using (member_id = app.member_id(family_id) or (child_id is null and app.is_core(family_id)) or (child_id is not null and app.can(family_id, child_id, 'messages')));
grant select on public.check_ins to authenticated;
create function public.check_in(p_family uuid, p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.family_members; r uuid;
begin
  select * into m from public.family_members where id = app.member_id(p_family);
  if m.id is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into public.check_ins(family_id, member_id, child_id, code) values (p_family, m.id, m.child_id, p_code) returning id into r;
  perform app.notify(o.user_id, p_family, 'safety', 'checkin.' || p_code, jsonb_build_object('member', m.display_name), '/home', 'checkin:' || r) from public.family_members o
    where o.family_id = p_family and o.id <> m.id and o.status = 'active' and case when m.child_id is null then o.role in ('owner','parent','guardian') else app.member_has_access(o.id, m.child_id, 'messages') end;
  return r;
end $$;

-- ---------- SOS. Never limited by plan or rate. ----------
create table public.emergency_alerts (
  id uuid primary key, family_id uuid not null, raised_by uuid not null, child_id uuid, is_test boolean not null, message text check (char_length(message) <= 500),
  lat double precision, lng double precision, location_at timestamptz, resolved_at timestamptz, resolved_by uuid, created_at timestamptz not null default now(),
  foreign key (raised_by, family_id) references public.family_members(id, family_id) on delete cascade);
create table public.emergency_deliveries (
  alert_id uuid not null references public.emergency_alerts(id) on delete cascade, member_id uuid not null references public.family_members(id) on delete cascade, notification_id uuid references public.notifications(id) on delete set null,
  acknowledged_at timestamptz, primary key (alert_id, member_id));
create function app.sees_alert(a uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.emergency_alerts e where e.id = a and (e.raised_by = app.member_id(e.family_id)
    or (app.is_member(e.family_id) and exists (select 1 from public.emergency_deliveries d where d.alert_id = a and d.member_id = app.member_id(e.family_id))))) $$;
alter table public.emergency_alerts enable row level security; alter table public.emergency_deliveries enable row level security;
create policy read on public.emergency_alerts for select to authenticated using (app.sees_alert(id));
create policy read on public.emergency_deliveries for select to authenticated using (app.sees_alert(alert_id));
grant select on public.emergency_alerts, public.emergency_deliveries to authenticated;

create function public.raise_emergency(p_id uuid, p_family uuid, p_is_test boolean, p_message text default null, p_lat double precision default null, p_lng double precision default null, p_location_at timestamptz default null) returns int
language plpgsql security definer set search_path = '' as $$
declare m public.family_members; o record; n int := 0;
begin
  select * into m from public.family_members where id = app.member_id(p_family);
  if m.id is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into public.emergency_alerts(id, family_id, raised_by, child_id, is_test, message, lat, lng, location_at) values (p_id, p_family, m.id, m.child_id, p_is_test, p_message, p_lat, p_lng, p_location_at) on conflict do nothing;
  if not found then return (select count(*) from public.emergency_deliveries where alert_id = p_id); end if;   -- a retry never alerts twice
  for o in select * from public.family_members x where x.family_id = p_family and x.id <> m.id and x.status = 'active' and (x.expires_at is null or x.expires_at > now())
      and case when m.child_id is null then x.role in ('owner','parent','guardian') else app.member_has_access(x.id, m.child_id, 'messages') end loop
    insert into public.emergency_deliveries(alert_id, member_id, notification_id) values (p_id, o.id,
      app.notify(o.user_id, p_family, 'safety', case when p_is_test then 'sos.test' else 'sos.alert' end, jsonb_build_object('member', m.display_name), '/emergency/' || p_id, 'sos:' || p_id));
    n := n + 1;
  end loop;
  return n;
end $$;
create function public.respond_emergency(p_alert uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.sees_alert(p_alert) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if p_action = 'acknowledge' then update public.emergency_deliveries d set acknowledged_at = coalesce(acknowledged_at, now()) from public.emergency_alerts e where e.id = p_alert and d.alert_id = p_alert and d.member_id = app.member_id(e.family_id);
  elsif p_action = 'resolve' then update public.emergency_alerts set resolved_at = now(), resolved_by = app.member_id(family_id) where id = p_alert and resolved_at is null;
  else raise exception 'invalid_action'; end if;
end $$;
-- What the person who raised the alert sees: an honest status for every recipient.
create function public.emergency_status(p_alert uuid) returns table(member_id uuid, name text, status text, acknowledged_at timestamptz) language sql stable security definer set search_path = '' as $$
  select d.member_id, fm.display_name, case when d.acknowledged_at is not null then 'acknowledged' else coalesce(nd.status, 'no_device') end, d.acknowledged_at
  from public.emergency_deliveries d join public.family_members fm on fm.id = d.member_id left join public.notification_deliveries nd on nd.notification_id = d.notification_id
  where d.alert_id = p_alert and app.sees_alert(p_alert) $$;

alter table public.notifications enable row level security; alter table public.notification_preferences enable row level security;
alter table public.push_tokens enable row level security; alter table public.notification_deliveries enable row level security;
create policy read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy mark on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy remove on public.notifications for delete to authenticated using (user_id = auth.uid());
create policy own on public.notification_preferences for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own on public.push_tokens for select to authenticated using (user_id = auth.uid());
grant select, update (read_at), delete on public.notifications to authenticated;
grant select, insert, update, delete on public.notification_preferences to authenticated;
grant select on public.push_tokens to authenticated;
create function public.register_push_token(p_token text, p_platform text) returns void language sql security definer set search_path = '' as $$
  insert into public.push_tokens(token, user_id, platform) select p_token, auth.uid(), p_platform where auth.uid() is not null
  on conflict (token) do update set user_id = auth.uid(), disabled_at = null, updated_at = now() $$;
create function public.remove_push_token(p_token text) returns void language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid() $$;
