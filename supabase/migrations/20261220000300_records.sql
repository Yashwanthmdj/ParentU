-- Child and family records. Every child-scoped table uses composite (child_id, family_id) keys so a row can never point across families.
create table public.emergency_contacts (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, child_id uuid,
  name text not null check (char_length(name) between 1 and 80), relationship text, phone text not null check (phone ~ '^\+?[0-9 ()-]{3,20}$'),
  priority int not null default 1, created_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create index on public.emergency_contacts(family_id, child_id);

-- ---------- documents ----------
create table public.document_folders (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, child_id uuid,
  name text not null check (char_length(name) between 1 and 60), created_at timestamptz not null default now(),
  unique (id, family_id), foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
select app.secure_child_table('public.document_folders', 'documents');

create table public.documents (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, child_id uuid,
  folder_id uuid, title text not null check (char_length(btrim(title)) between 1 and 160),
  category text not null check (category in ('birth_certificate','school_record','report_card','transfer_certificate','admission','identity','passport','insurance','medical_report','vaccination','prescription','fee_receipt','certificate','other')),
  tags text[] not null default '{}', expires_on date, notes text check (char_length(notes) <= 2000),
  ocr_text text, deleted_at timestamptz, created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, family_id), foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade,
  foreign key (folder_id, family_id) references public.document_folders(id, family_id) on delete set null (folder_id));
create index on public.documents(family_id, child_id, created_at desc);
create index on public.documents(family_id, expires_on) where expires_on is not null and deleted_at is null;
create index documents_search on public.documents using gin ((title || ' ' || coalesce(ocr_text, '')) extensions.gin_trgm_ops);

create table public.document_permissions (
  id uuid primary key default gen_random_uuid(), document_id uuid not null, family_id uuid not null, member_id uuid not null,
  expires_at timestamptz, revoked_at timestamptz, granted_by uuid default auth.uid(), created_at timestamptz not null default now(),
  foreign key (document_id, family_id) references public.documents(id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.family_members(id, family_id) on delete cascade);
create unique index on public.document_permissions(document_id, member_id) where revoked_at is null;

create table public.document_versions (
  id uuid primary key default gen_random_uuid(), document_id uuid not null, family_id uuid not null, version int not null,
  storage_path text not null unique, mime text not null check (mime in ('application/pdf','image/jpeg','image/png','image/webp')),
  size_bytes bigint not null check (size_bytes between 1 and 26214400), sha256 text check (sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending','ready','rejected')),
  created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  unique (document_id, version), foreign key (document_id, family_id) references public.documents(id, family_id) on delete cascade);
create index on public.document_versions(family_id);

create table public.document_access_logs (
  id bigint generated always as identity primary key, document_id uuid not null references public.documents(id) on delete cascade, family_id uuid not null,
  user_id uuid not null, action text not null check (action in ('preview','download')), created_at timestamptz not null default now());
create index on public.document_access_logs(document_id, created_at desc);

-- Health-category documents need the health scope as well as documents.
create function app.can_doc(d public.documents, need_edit boolean) returns boolean language sql stable security definer set search_path = '' as $$
  select (app.can(d.family_id, d.child_id, 'documents', need_edit)
      and (d.category not in ('medical_report','vaccination','prescription') or app.can(d.family_id, d.child_id, 'health', need_edit)))
    or (not need_edit and d.deleted_at is null and exists (select 1 from public.document_permissions p where p.document_id = d.id and p.revoked_at is null
      and (p.expires_at is null or p.expires_at > now()) and p.member_id = app.member_id(d.family_id))) $$;
create function app.can_doc_id(d uuid, need_edit boolean) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select app.can_doc(x, need_edit) from public.documents x where x.id = d), false) $$;

alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.document_permissions enable row level security;
alter table public.document_access_logs enable row level security;
create policy read on public.documents for select to authenticated using (app.can_doc(documents, false));
create policy change on public.documents for update to authenticated using (app.can_doc(documents, true)) with check (app.can_doc(documents, true));
create policy remove on public.documents for delete to authenticated using (deleted_at is not null and app.can_doc(documents, true));
create policy read on public.document_versions for select to authenticated using (app.can_doc_id(document_id, false));
create policy read on public.document_permissions for select to authenticated using (app.can_doc_id(document_id, true) or member_id = app.member_id(family_id));
create policy share on public.document_permissions for insert to authenticated with check (app.can_doc_id(document_id, true));
create policy unshare on public.document_permissions for update to authenticated using (app.can_doc_id(document_id, true)) with check (app.can_doc_id(document_id, true));
create policy read on public.document_access_logs for select to authenticated using (app.can_doc_id(document_id, true));
grant select, delete on public.documents to authenticated;
grant update (title, category, tags, folder_id, expires_on, notes, deleted_at, ocr_text) on public.documents to authenticated;
grant select on public.document_versions, public.document_access_logs to authenticated;
grant select, insert, update (revoked_at, expires_at) on public.document_permissions to authenticated;
create trigger touch before update on public.documents for each row execute function app.touch();

create function public.storage_usage(p_family uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_member(p_family) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return (select jsonb_build_object('used_bytes', coalesce(sum(size_bytes), 0), 'limit_bytes', app.plan_limit(p_family, 'storage_mb') * 1048576)
    from public.document_versions where family_id = p_family and status <> 'rejected');
end $$;

-- Step 1 of upload: authorise, check quota, reserve a server-chosen path. Pass p_document to add a version.
create function public.begin_document_upload(p_family uuid, p_child uuid, p_title text, p_category text, p_mime text, p_size bigint, p_sha256 text,
  p_document uuid default null, p_expires_on date default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare d uuid := p_document; v uuid := gen_random_uuid(); used bigint; n int; path text; dup uuid;
begin
  if d is null then
    if not app.can(p_family, p_child, 'documents', true)
      or (p_category in ('medical_report','vaccination','prescription') and not app.can(p_family, p_child, 'health', true)) then raise exception 'not_allowed' using errcode = '42501'; end if;
  else
    select family_id into p_family from public.documents where id = d and deleted_at is null;
    if p_family is null or not app.can_doc_id(d, true) then raise exception 'not_allowed' using errcode = '42501'; end if;
  end if;
  perform 1 from public.families where id = p_family for update;
  select coalesce(sum(size_bytes), 0) into used from public.document_versions where family_id = p_family and status <> 'rejected';
  if used + p_size > app.plan_limit(p_family, 'storage_mb') * 1048576 then raise exception 'storage_quota'; end if;
  if d is null then
    select x.id into dup from public.documents x join public.document_versions dv on dv.document_id = x.id
      where x.family_id = p_family and dv.sha256 = p_sha256 and dv.status = 'ready' and x.deleted_at is null and app.can_doc(x, false) limit 1;
    insert into public.documents(family_id, child_id, title, category, expires_on) values (p_family, p_child, p_title, p_category, p_expires_on) returning id into d;
  end if;
  select coalesce(max(version), 0) + 1 into n from public.document_versions where document_id = d;
  path := p_family || '/' || d || '/' || v;
  insert into public.document_versions(id, document_id, family_id, version, storage_path, mime, size_bytes, sha256) values (v, d, p_family, n, path, p_mime, p_size, p_sha256);
  return jsonb_build_object('document_id', d, 'version_id', v, 'path', path, 'duplicate_of', dup);
end $$;

create function app.owns_pending_upload(path text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.document_versions where storage_path = path and status = 'pending' and created_by = auth.uid() and created_at > now() - interval '1 hour') $$;

-- Every download passes here first: it authorises and logs, and only then does server code sign a short-lived URL.
create function public.authorize_document_access(p_document uuid, p_action text, p_version uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.document_versions;
begin
  if not app.can_doc_id(p_document, false) then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v from public.document_versions where document_id = p_document and status = 'ready' and (p_version is null or id = p_version) order by version desc limit 1;
  if v.id is null then raise exception 'not_found'; end if;
  insert into public.document_access_logs(document_id, family_id, user_id, action) values (p_document, v.family_id, auth.uid(), p_action);
  return jsonb_build_object('path', v.storage_path, 'mime', v.mime);
end $$;

-- ---------- education ----------
create table public.schools (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null,
  name text not null check (char_length(name) between 1 and 120), class_name text, section text, academic_year text, phone text, address text, is_current boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create unique index on public.schools(child_id) where is_current;
create table public.subjects (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null,
  name text not null check (char_length(name) between 1 and 60), teacher text, goal_percent numeric(5,2) check (goal_percent between 0 and 100),
  created_at timestamptz not null default now(), unique (id, child_id), unique (child_id, name),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create table public.timetable_slots (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null,
  weekday int not null check (weekday between 0 and 6), starts time not null, ends time not null, title text not null check (char_length(title) between 1 and 80),
  kind text not null default 'class' check (kind in ('school','class','tuition','activity')), location text, created_at timestamptz not null default now(),
  check (ends > starts), foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create index on public.timetable_slots(child_id, weekday);
create table public.assignments (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null, subject_id uuid,
  title text not null check (char_length(title) between 1 and 160), details text check (char_length(details) <= 4000), kind text not null default 'homework' check (kind in ('homework','project','reading','other')),
  due_on date not null, completed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade,
  foreign key (subject_id, child_id) references public.subjects(id, child_id) on delete set null (subject_id));
create index on public.assignments(child_id, due_on);
create table public.examinations (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null,
  name text not null check (char_length(name) between 1 and 120), held_on date not null, document_id uuid references public.documents(id) on delete set null,
  confirmed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, child_id, family_id), foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create index on public.examinations(child_id, held_on);
create table public.examination_results (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null, exam_id uuid not null,
  subject text not null check (char_length(subject) between 1 and 60), marks numeric(7,2), max_marks numeric(7,2), grade text check (char_length(grade) <= 10),
  created_at timestamptz not null default now(), unique (exam_id, subject),
  check (marks is not null or grade is not null), check (marks is null or (max_marks > 0 and marks between 0 and max_marks)),
  foreign key (exam_id, child_id, family_id) references public.examinations(id, child_id, family_id) on delete cascade);
create table public.attendance (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null, day date not null,
  status text not null check (status in ('present','absent','late','holiday')), created_at timestamptz not null default now(), unique (child_id, day),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create table public.school_circulars (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null,
  source_text text not null check (char_length(source_text) <= 20000), fingerprint text not null, extracted jsonb not null, event_on date,
  supersedes uuid references public.school_circulars(id) on delete set null, status text not null default 'confirmed' check (status in ('confirmed','superseded','cancelled')),
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), unique (id, child_id), unique (child_id, fingerprint),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create table public.packing_items (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null, for_day date not null,
  label text not null check (char_length(label) between 1 and 120), quantity int not null default 1 check (quantity between 1 and 99),
  packed_at timestamptz, changed_note text, circular_id uuid references public.school_circulars(id) on delete set null, removed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create index on public.packing_items(child_id, for_day);
create unique index packing_one_label on public.packing_items(child_id, for_day, lower(label)) where removed_at is null;
do $$ declare t text; begin
  foreach t in array array['schools','subjects','timetable_slots','assignments','examinations','examination_results','attendance','school_circulars','packing_items'] loop
    perform app.secure_child_table(('public.' || t)::regclass, 'education'); end loop; end $$;

-- A child may tick their own homework and bag items, and nothing else.
create function public.child_set_done(p_kind text, p_id uuid, p_done boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'assignment' then update public.assignments set completed_at = case when p_done then now() end where id = p_id and app.is_self(child_id);
  elsif p_kind = 'packing' then update public.packing_items set packed_at = case when p_done then now() end, changed_note = null where id = p_id and app.is_self(child_id);
  elsif p_kind = 'task' then update public.tasks set completed_at = case when p_done then now() end where id = p_id and app.is_self(child_id);
  else raise exception 'invalid_kind'; end if;
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
end $$;

-- ---------- health ----------
create table public.health_profiles (
  child_id uuid primary key, family_id uuid not null, blood_group text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  allergies text[] not null default '{}', conditions text check (char_length(conditions) <= 2000), emergency_notes text check (char_length(emergency_notes) <= 1000),
  show_on_emergency_card boolean not null default false, updated_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create table public.health_records (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null,
  kind text not null check (kind in ('history','vaccination','prescription','hospital','insurance')), title text not null check (char_length(title) between 1 and 160),
  details text check (char_length(details) <= 4000), provider text, recorded_on date not null, next_due_on date, document_id uuid references public.documents(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create index on public.health_records(child_id, kind, recorded_on desc);
create table public.medical_appointments (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null, doctor text not null, phone text, place text, reason text,
  starts_at timestamptz not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create table public.medication_reminders (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null, name text not null, instructions text,
  times time[] not null check (cardinality(times) between 1 and 8), starts_on date not null, ends_on date, confirmed_by_guardian boolean not null default false check (confirmed_by_guardian),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create table public.growth_measurements (
  id uuid primary key default gen_random_uuid(), family_id uuid not null, child_id uuid not null, measured_on date not null,
  height_mm int check (height_mm between 200 and 2500), weight_g int check (weight_g between 500 and 300000), created_at timestamptz not null default now(),
  check (height_mm is not null or weight_g is not null), unique (child_id, measured_on),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
do $$ declare t text; begin
  foreach t in array array['health_profiles','health_records','medical_appointments','medication_reminders','growth_measurements'] loop
    perform app.secure_child_table(('public.' || t)::regclass, 'health'); end loop; end $$;

-- ---------- calendar and tasks ----------
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, child_id uuid,
  title text not null check (char_length(title) between 1 and 160), notes text check (char_length(notes) <= 4000), location text,
  kind text not null default 'family' check (kind in ('school','medical','birthday','sports','tuition','exam','family','fee','document','holiday','meeting')),
  -- Wall-clock start plus IANA zone, so a 4 pm class stays at 4 pm when daylight saving changes.
  starts_local timestamp not null, duration_min int not null default 60 check (duration_min between 0 and 20160), all_day boolean not null default false,
  timezone text not null, recurrence jsonb, remind_min int[] not null default '{}', circular_id uuid references public.school_circulars(id) on delete set null,
  cancelled_at timestamptz, created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, family_id), foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create index on public.calendar_events(family_id, starts_local);
create table public.event_exceptions (
  event_id uuid not null, family_id uuid not null, occurrence_on date not null, primary key (event_id, occurrence_on),
  foreign key (event_id, family_id) references public.calendar_events(id, family_id) on delete cascade);
create table public.tasks (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, child_id uuid, parent_id uuid references public.tasks(id) on delete cascade,
  assignee_id uuid, title text not null check (char_length(title) between 1 and 160), due_on date, priority text not null default 'normal' check (priority in ('low','normal','high')),
  snoozed_until date, completed_at timestamptz, created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade,
  foreign key (assignee_id, family_id) references public.family_members(id, family_id));
create index on public.tasks(family_id, due_on) where completed_at is null;
select app.secure_child_table('public.calendar_events', 'calendar');
select app.secure_child_table('public.tasks', 'calendar');
alter table public.event_exceptions enable row level security;
create policy read on public.event_exceptions for select to authenticated using (exists (select 1 from public.calendar_events e where e.id = event_id));
create policy write on public.event_exceptions for all to authenticated
  using (exists (select 1 from public.calendar_events e where e.id = event_id and app.can(e.family_id, e.child_id, 'calendar', true)))
  with check (exists (select 1 from public.calendar_events e where e.id = event_id and app.can(e.family_id, e.child_id, 'calendar', true)));
grant select, insert, delete on public.event_exceptions to authenticated;

-- ---------- expenses: integer minor units only ----------
create table public.expenses (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, child_id uuid,
  title text not null check (char_length(title) between 1 and 160),
  category text not null check (category in ('school_fees','transportation','tuition','books','stationery','sports','healthcare','clothing','pocket_money','food','entertainment','miscellaneous')),
  amount_minor bigint not null check (amount_minor between 1 and 100000000000), currency text not null check (currency in ('INR','USD')),
  due_on date not null, paid_on date, repeat_months int check (repeat_months in (1,3,6,12)), series_id uuid, receipt_document_id uuid references public.documents(id) on delete set null,
  notes text check (char_length(notes) <= 2000), circular_id uuid references public.school_circulars(id) on delete set null,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create index on public.expenses(family_id, due_on desc);
create unique index on public.expenses(series_id, due_on) where series_id is not null;
create table public.budgets (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, child_id uuid, category text,
  amount_minor bigint not null check (amount_minor > 0), currency text not null check (currency in ('INR','USD')), created_at timestamptz not null default now(),
  unique nulls not distinct (family_id, child_id, category, currency), foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
select app.secure_child_table('public.expenses', 'expenses');
select app.secure_child_table('public.budgets', 'expenses');

-- Paying a repeating expense creates the next one exactly once.
create function app.next_expense() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.paid_on is not null and old.paid_on is null and new.repeat_months is not null then
    if new.series_id is null then new.series_id := new.id; end if;
    insert into public.expenses(family_id, child_id, title, category, amount_minor, currency, due_on, repeat_months, series_id, created_by)
    values (new.family_id, new.child_id, new.title, new.category, new.amount_minor, new.currency, (new.due_on + make_interval(months => new.repeat_months))::date, new.repeat_months, new.series_id, new.created_by)
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger repeat before update on public.expenses for each row execute function app.next_expense();

-- ---------- memories ----------
create table public.albums (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, child_id uuid, name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(), unique (id, family_id), foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade);
create table public.memories (
  id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id) on delete cascade, child_id uuid, album_id uuid,
  kind text not null default 'note' check (kind in ('note','photo','video','voice','milestone','achievement','birthday','first_day','certificate')),
  title text not null check (char_length(title) between 1 and 160), body text check (char_length(body) <= 4000), happened_on date not null,
  media_path text, media_mime text, created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, family_id), foreign key (child_id, family_id) references public.children(id, family_id) on delete cascade, foreign key (album_id, family_id) references public.albums(id, family_id) on delete set null (album_id));
create index on public.memories(family_id, happened_on desc);
create table public.memory_comments (
  id uuid primary key default gen_random_uuid(), memory_id uuid not null, family_id uuid not null, member_id uuid not null, body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(), foreign key (memory_id, family_id) references public.memories(id, family_id) on delete cascade,
  foreign key (member_id, family_id) references public.family_members(id, family_id) on delete cascade);
select app.secure_child_table('public.albums', 'memories');
select app.secure_child_table('public.memories', 'memories');
alter table public.memory_comments enable row level security;
create policy read on public.memory_comments for select to authenticated using (exists (select 1 from public.memories m where m.id = memory_id));
create policy add on public.memory_comments for insert to authenticated with check (member_id = app.member_id(family_id) and exists (select 1 from public.memories m where m.id = memory_id));
create policy remove on public.memory_comments for delete to authenticated using (member_id = app.member_id(family_id));
grant select, insert, delete on public.memory_comments to authenticated;

alter table public.emergency_contacts enable row level security;
create policy read on public.emergency_contacts for select to authenticated using (app.is_member(family_id) and (child_id is null or app.can(family_id, child_id, 'profile')));
create policy write on public.emergency_contacts for all to authenticated using (app.is_core(family_id) and (child_id is null or app.can(family_id, child_id, 'profile', true)))
  with check (app.is_core(family_id) and (child_id is null or app.can(family_id, child_id, 'profile', true)));
grant select, insert, update, delete on public.emergency_contacts to authenticated;

-- Confirmed circular → events, packing list, payment and tasks, in one transaction.
-- p: {title, event_on, uniform, items:[{label,quantity}], amount_minor, currency, due_on, action, cancelled}
create function public.confirm_circular(p_child uuid, p_source text, p_fingerprint text, p jsonb, p_supersedes uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f uuid; c uuid; tz text; d date := (p->>'event_on')::date; it record; old_item record; n_new int := 0; n_changed int := 0; n_removed int := 0;
begin
  select ch.family_id, fam.timezone into f, tz from public.children ch join public.families fam on fam.id = ch.family_id where ch.id = p_child;
  if f is null or not app.can(f, p_child, 'education', true) then raise exception 'not_allowed' using errcode = '42501'; end if;
  perform 1 from public.children where id = p_child for update;
  select id into c from public.school_circulars where child_id = p_child and fingerprint = p_fingerprint;
  if c is not null then return jsonb_build_object('circular_id', c, 'duplicate', true); end if;
  if p_supersedes is not null and not exists (select 1 from public.school_circulars where id = p_supersedes and child_id = p_child) then raise exception 'not_found'; end if;
  insert into public.school_circulars(family_id, child_id, source_text, fingerprint, extracted, event_on, supersedes, status)
  values (f, p_child, p_source, p_fingerprint, p, d, p_supersedes, case when coalesce((p->>'cancelled')::boolean, false) then 'cancelled' else 'confirmed' end) returning id into c;

  if p_supersedes is not null then
    update public.school_circulars set status = 'superseded' where id = p_supersedes;
    update public.calendar_events set cancelled_at = now() where circular_id = p_supersedes and cancelled_at is null;
    delete from public.expenses where circular_id = p_supersedes and paid_on is null;
    delete from public.tasks where circular_id = p_supersedes and completed_at is null;
  end if;

  if coalesce((p->>'cancelled')::boolean, false) then
    update public.packing_items set removed_at = now() where circular_id = p_supersedes and removed_at is null;
    get diagnostics n_removed = row_count;
  else
    if d is not null then
      insert into public.calendar_events(family_id, child_id, title, kind, starts_local, all_day, duration_min, timezone, circular_id, remind_min)
      values (f, p_child, coalesce(nullif(p->>'title', ''), 'School notice'), 'school', d, true, 0, tz, c, '{720}');
      for it in select left(btrim(x->>'label'), 120) label, greatest(1, least(99, coalesce((x->>'quantity')::int, 1))) quantity from jsonb_array_elements(coalesce(p->'items', '[]') ||
          case when nullif(p->>'uniform', '') is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('label', p->>'uniform', 'quantity', 1)) end) x loop
        select * into old_item from public.packing_items where child_id = p_child and for_day = d and lower(label) = lower(it.label) and removed_at is null;
        if old_item.id is null then
          insert into public.packing_items(family_id, child_id, for_day, label, quantity, circular_id, changed_note)
          values (f, p_child, d, it.label, it.quantity, c, case when p_supersedes is not null then 'added' end); n_new := n_new + 1;
        elsif old_item.quantity <> it.quantity then
          -- Only the affected item is reopened, and the parent sees what changed.
          update public.packing_items set quantity = it.quantity, packed_at = null, changed_note = old_item.quantity || ' → ' || it.quantity, circular_id = c where id = old_item.id; n_changed := n_changed + 1;
        else update public.packing_items set circular_id = c where id = old_item.id; end if;
      end loop;
    end if;
    update public.packing_items set removed_at = now() where p_supersedes is not null and circular_id = p_supersedes and removed_at is null;
    get diagnostics n_removed = row_count;
    if (p->>'amount_minor')::bigint > 0 then
      insert into public.expenses(family_id, child_id, title, category, amount_minor, currency, due_on, circular_id)
      values (f, p_child, coalesce(nullif(p->>'title', ''), 'School payment'), 'school_fees', (p->>'amount_minor')::bigint, p->>'currency', coalesce((p->>'due_on')::date, d, (now() at time zone tz)::date), c);
    end if;
    if nullif(p->>'action', '') is not null then
      insert into public.tasks(family_id, child_id, title, due_on, circular_id) values (f, p_child, left(p->>'action', 160), coalesce((p->>'due_on')::date, d), c);
    end if;
  end if;
  perform app.notify_child_scope(p_child, 'education', 'education', 'circular.confirmed', jsonb_build_object('child', (select name from public.children where id = p_child)), '/child/' || p_child, 'circular:' || c);
  return jsonb_build_object('circular_id', c, 'duplicate', false, 'added', n_new, 'changed', n_changed, 'removed', n_removed);
end $$;
alter table public.tasks add column circular_id uuid references public.school_circulars(id) on delete set null;
