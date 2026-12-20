-- Messages from the public contact form have no account to reply to, so support needs the address the visitor typed.
-- Tickets from signed-in people still show no email address.
create or replace function public.admin_list(p_kind text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  case p_kind
    when 'tickets' then perform app.require_admin('support'); return (select coalesce(jsonb_agg(t order by t.created_at desc), '[]') from (select id, case when user_id is null then email end as contact_email, subject, body, status, reply, created_at from public.support_tickets order by created_at desc limit 200) t);
    when 'flags' then perform app.require_admin('support','analyst'); return (select coalesce(jsonb_agg(f order by f.key), '[]') from public.feature_flags f);
    when 'plans' then perform app.require_admin('finance','analyst'); return (select jsonb_agg(p order by p.id) from public.plans p);
    when 'audit' then perform app.require_admin(); return (select coalesce(jsonb_agg(a order by a.id desc), '[]') from (select * from public.admin_audit_logs order by id desc limit 200) a);
    when 'announcements' then perform app.require_admin('support'); return (select coalesce(jsonb_agg(a order by a.starts_at desc), '[]') from public.announcements a);
    else raise exception 'invalid_kind'; end case;
end $$;
