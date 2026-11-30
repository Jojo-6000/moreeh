-- Moreeh for Expired! — run once in the Expired! project's SQL Editor (after connector/setup.sql). Safe to run again.
-- Adds what Moreeh's pages need (bug-report status, admin notes, settings, key schedule) and read-only
-- dashboard functions. Doesn't change or delete any of the app's own data.

-- Bug reports: a status and an admin note.
alter table public.expired_bug_reports add column if not exists status text not null default 'new';
alter table public.expired_bug_reports add column if not exists admin_note text;
alter table public.expired_bug_reports add column if not exists updated_at timestamptz not null default now();
do $$ begin
  alter table public.expired_bug_reports add constraint expired_bug_reports_status_check check (status in ('new', 'investigating', 'fixed', 'wont_fix'));
exception when duplicate_object then null; end $$;

create table if not exists public.admin_notes (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  admin_email text not null default '',
  note text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.moreeh_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.moreeh_keys (
  id uuid primary key default gen_random_uuid(),
  app text not null default 'Expired!',
  name text not null,
  service text not null default '',
  stored_in text not null default '',
  purpose text not null default '',
  console_url text,
  created_on date,
  expires_on date,
  rotate_months integer check (rotate_months is null or rotate_months between 1 and 60),
  last_rotated date,
  health_check text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.admin_notes enable row level security;
alter table public.moreeh_settings enable row level security;
alter table public.moreeh_keys enable row level security;
revoke all on public.admin_notes, public.moreeh_settings, public.moreeh_keys from anon, authenticated;
grant all on public.admin_notes, public.moreeh_settings, public.moreeh_keys, public.expired_bug_reports, public.admin_audit, public.admins to service_role;
grant usage, select on all sequences in schema public to service_role;
insert into public.moreeh_settings (key, value) values ('ai_cost', '{"scan": 0.004, "recipe": 0.006, "scan_gate": 0.001}') on conflict (key) do nothing;

-- Overview: users, items and food saved or thrown away.
create or replace function public.moreeh_overview(p_days integer default 7)
returns jsonb language sql stable security definer set search_path = public as $$
  with since as (select now() - make_interval(days => greatest(1, least(p_days, 365))) t)
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'new_users', (select count(*) from auth.users, since where created_at > since.t),
    'active_users', (select count(*) from auth.users, since where last_sign_in_at > since.t),
    'items', (select count(*) from fridge_items),
    'items_new', (select count(*) from fridge_items, since where created_at > since.t),
    'in_fridge', (select count(*) from fridge_items where status = 'active'),
    'expiring_3d', (select count(*) from fridge_items where status = 'active' and expires_at < now() + interval '3 days'),
    'used', (select count(*) from fridge_items, since where status = 'used' and resolved_at > since.t),
    'tossed', (select count(*) from fridge_items, since where status = 'tossed' and resolved_at > since.t),
    'saved', (select coalesce(jsonb_object_agg(currency_code, v), '{}'::jsonb) from (select currency_code, sum(coalesce(valuation_amount, estimated_value)) v from fridge_items, since where status = 'used' and resolved_at > since.t group by 1) x),
    'wasted', (select coalesce(jsonb_object_agg(currency_code, v), '{}'::jsonb) from (select currency_code, sum(coalesce(valuation_amount, estimated_value)) v from fridge_items, since where status = 'tossed' and resolved_at > since.t group by 1) x),
    'ai_calls', (select coalesce(sum(calls), 0) from use_it_up_ai_usage, since where day >= since.t::date),
    'reports_open', (select count(*) from expired_bug_reports where status in ('new', 'investigating')),
    'reports_new', (select count(*) from expired_bug_reports where status = 'new'),
    'per_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'value', (select count(*) from fridge_items where created_at >= d and created_at < d + interval '1 day')) order by d), '[]'::jsonb)
                from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d)
  );
$$;

-- Insights: categories, saved vs wasted, AI use, busiest users.
create or replace function public.moreeh_insights(p_days integer default 30)
returns jsonb language sql stable security definer set search_path = public as $$
  with since as (select now() - make_interval(days => greatest(1, least(p_days, 365))) t)
  select jsonb_build_object(
    'days', p_days,
    'status', (select jsonb_build_object('active', count(*) filter (where status = 'active'), 'used', count(*) filter (where status = 'used'), 'tossed', count(*) filter (where status = 'tossed')) from fridge_items),
    'categories', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select category, count(*) n, count(*) filter (where status = 'used') used, count(*) filter (where status = 'tossed') tossed from fridge_items group by 1) x),
    'value', (select coalesce(jsonb_agg(x order by x.currency_code), '[]'::jsonb) from (select currency_code, sum(coalesce(valuation_amount, estimated_value)) filter (where status = 'used') saved, sum(coalesce(valuation_amount, estimated_value)) filter (where status = 'tossed') wasted, sum(coalesce(valuation_amount, estimated_value)) filter (where status = 'active') in_fridge from fridge_items group by 1) x),
    'resolved_per_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date,
          'used', (select count(*) from fridge_items where status = 'used' and resolved_at >= d and resolved_at < d + interval '1 day'),
          'tossed', (select count(*) from fridge_items where status = 'tossed' and resolved_at >= d and resolved_at < d + interval '1 day')) order by d), '[]'::jsonb)
        from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d),
    'ai_actions', (select coalesce(jsonb_agg(x order by x.calls desc), '[]'::jsonb) from (select action, sum(calls) calls, count(distinct user_id) users from use_it_up_ai_usage, since where day >= since.t::date group by 1) x),
    'ai_per_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'value', (select coalesce(sum(calls), 0) from use_it_up_ai_usage where day = d::date)) order by d), '[]'::jsonb)
        from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d),
    'top_users', (select coalesce(jsonb_agg(x order by x.items desc), '[]'::jsonb) from (select u.email, count(i.*) items, count(i.*) filter (where i.status = 'used') used, count(i.*) filter (where i.status = 'tossed') tossed from auth.users u join fridge_items i on i.user_id = u.id group by 1 order by 2 desc limit 10) x),
    'avg_days_left', (select round(avg(extract(epoch from (expires_at - created_at)) / 86400)::numeric, 1) from fridge_items)
  );
$$;

-- Users list (search by email, name or ID).
create or replace function public.moreeh_users(p_q text default '', p_filter text default 'all')
returns jsonb language sql stable security definer set search_path = public as $$
  with u as (
    select u.id, u.email, u.created_at, u.last_sign_in_at, u.banned_until, p.display_name,
      (select count(*) from fridge_items i where i.user_id = u.id) items,
      (select count(*) from fridge_items i where i.user_id = u.id and i.status = 'active') active,
      (select count(*) from fridge_items i where i.user_id = u.id and i.status = 'used') used,
      (select count(*) from fridge_items i where i.user_id = u.id and i.status = 'tossed') tossed,
      (select coalesce(sum(calls), 0) from use_it_up_ai_usage a where a.user_id = u.id) ai_calls,
      (select count(*) from expired_bug_reports b where b.user_id = u.id) reports
    from auth.users u left join expired_profiles p on p.user_id = u.id
    where coalesce(p_q, '') = '' or u.email ilike '%' || p_q || '%' or p.display_name ilike '%' || p_q || '%' or u.id::text = p_q)
  select jsonb_build_object(
    'summary', jsonb_build_object('users', (select count(*) from auth.users), 'new_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'active_30d', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'), 'items', (select count(*) from fridge_items),
      'reports_open', (select count(*) from expired_bug_reports where status in ('new', 'investigating'))),
    'users', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from u
      where p_filter = 'all' or (p_filter = 'new' and created_at > now() - interval '7 days') or (p_filter = 'active' and last_sign_in_at > now() - interval '30 days')
         or (p_filter = 'suspended' and banned_until > now()) or (p_filter = 'reported' and reports > 0)
      order by created_at desc limit 300) x), '[]'::jsonb));
$$;

-- One user.
create or replace function public.moreeh_user(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'user', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at, 'banned_until', u.banned_until, 'name', p.display_name)
             from auth.users u left join expired_profiles p on p.user_id = u.id where u.id = p_id),
    'counts', (select jsonb_build_object('items', count(*), 'active', count(*) filter (where status = 'active'), 'used', count(*) filter (where status = 'used'), 'tossed', count(*) filter (where status = 'tossed'),
               'expiring_3d', count(*) filter (where status = 'active' and expires_at < now() + interval '3 days')) from fridge_items where user_id = p_id),
    'value', (select coalesce(jsonb_agg(x order by x.currency_code), '[]'::jsonb) from (select currency_code, sum(coalesce(valuation_amount, estimated_value)) filter (where status = 'used') saved, sum(coalesce(valuation_amount, estimated_value)) filter (where status = 'tossed') wasted from fridge_items where user_id = p_id group by 1) x),
    'ai', (select coalesce(jsonb_agg(x order by x.calls desc), '[]'::jsonb) from (select action, sum(calls) calls, max(day) last_day from use_it_up_ai_usage where user_id = p_id group by 1) x),
    'items', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (select name, category, status, expires_at, created_at, resolved_at, currency_code, coalesce(valuation_amount, estimated_value) value from fridge_items where user_id = p_id order by created_at desc limit 25) x),
    'reports', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (select id, description, status, admin_note, created_at from expired_bug_reports where user_id = p_id) x),
    'notes', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (select note, admin_email, created_at from admin_notes where user_id = p_id) x)
  );
$$;

-- Bug reports inbox.
create or replace function public.moreeh_support(p_status text default 'open')
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'counts', (select jsonb_build_object('open', count(*) filter (where status in ('new', 'investigating')), 'new', count(*) filter (where status = 'new'), 'investigating', count(*) filter (where status = 'investigating'),
               'fixed', count(*) filter (where status = 'fixed'), 'wont_fix', count(*) filter (where status = 'wont_fix'), 'all', count(*)) from expired_bug_reports),
    'items', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select b.id, b.user_id, u.email, b.description, b.status, b.admin_note, b.created_at, b.updated_at from expired_bug_reports b left join auth.users u on u.id = b.user_id
      where p_status = 'all' or (p_status = 'open' and b.status in ('new', 'investigating')) or b.status = p_status
      order by b.created_at desc limit 200) x), '[]'::jsonb));
$$;

-- AI use for the Finance page (cost is estimated from Moreeh's cost-per-call settings).
create or replace function public.moreeh_ai_usage(p_days integer default 30)
returns jsonb language sql stable security definer set search_path = public as $$
  with since as (select (now() - make_interval(days => greatest(1, least(p_days, 365))))::date t)
  select jsonb_build_object(
    'by_action', (select coalesce(jsonb_object_agg(action, calls), '{}'::jsonb) from (select action, sum(calls) calls from use_it_up_ai_usage, since where day >= since.t group by 1) x),
    'month', (select coalesce(jsonb_object_agg(action, calls), '{}'::jsonb) from (select action, sum(calls) calls from use_it_up_ai_usage where day >= date_trunc('month', now())::date group by 1) x),
    'per_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'by', (select coalesce(jsonb_object_agg(action, calls), '{}'::jsonb) from (select action, sum(calls) calls from use_it_up_ai_usage where day = d::date group by 1) y)) order by d), '[]'::jsonb)
        from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d),
    'users', (select count(distinct user_id) from use_it_up_ai_usage, since where day >= since.t)
  );
$$;

revoke all on function public.moreeh_overview(integer), public.moreeh_insights(integer), public.moreeh_users(text, text), public.moreeh_user(uuid), public.moreeh_support(text), public.moreeh_ai_usage(integer) from public, anon, authenticated;
grant execute on function public.moreeh_overview(integer), public.moreeh_insights(integer), public.moreeh_users(text, text), public.moreeh_user(uuid), public.moreeh_support(text), public.moreeh_ai_usage(integer) to service_role;

-- Safety review: photos the scan's safety check refused. Expired!'s scan-fridge function writes a row here
-- (with the user and the decision) whenever it blocks a photo or asks for a retake. No photo is stored.
create table if not exists public.safety_events (
  id bigserial primary key,
  user_id uuid references auth.users (id) on delete cascade,
  decision text not null check (decision in ('block', 'retake')),
  source text not null default 'scan',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  note text
);
create index if not exists safety_events_user_idx on public.safety_events (user_id, created_at desc);
alter table public.safety_events enable row level security;
revoke all on public.safety_events from anon, authenticated;
grant all on public.safety_events to service_role;
grant usage, select on all sequences in schema public to service_role;

create or replace function public.moreeh_safety(p_status text default 'open')
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'counts', (select jsonb_build_object('open', count(*) filter (where decision = 'block' and reviewed_at is null), 'blocked_7d', count(*) filter (where decision = 'block' and created_at > now() - interval '7 days'),
               'retake_7d', count(*) filter (where decision = 'retake' and created_at > now() - interval '7 days'), 'all', count(*)) from safety_events),
    'repeat', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select u.email, e.user_id, count(*) n from safety_events e left join auth.users u on u.id = e.user_id where e.decision = 'block' and e.created_at > now() - interval '30 days' group by 1, 2 having count(*) >= 3 order by 3 desc limit 10) x),
    'items', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select e.id, e.user_id, u.email, e.decision, e.source, e.created_at, e.reviewed_at, e.note, u.banned_until,
        (select count(*) from safety_events e2 where e2.user_id = e.user_id and e2.decision = 'block') blocks
      from safety_events e left join auth.users u on u.id = e.user_id
      where p_status = 'all' or (p_status = 'open' and e.decision = 'block' and e.reviewed_at is null) or (p_status = 'retake' and e.decision = 'retake') or (p_status = 'reviewed' and e.reviewed_at is not null)
      order by e.created_at desc limit 200) x), '[]'::jsonb));
$$;
revoke all on function public.moreeh_safety(text) from public, anon, authenticated;
grant execute on function public.moreeh_safety(text) to service_role;

-- ===== Tickets view (replaces item used / thrown-away stats) =====
-- In Expired!, each AI use is a ticket: a photo scan or a recipe idea. The scan's safety check (scan_gate) runs
-- before every scan and isn't a ticket; checks without a scan after them are roughly the photos it refused.
create or replace function public.moreeh_overview(p_days integer default 7)
returns jsonb language sql stable security definer set search_path = public as $$
  with since as (select (now() - make_interval(days => greatest(1, least(p_days, 365)))) t)
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'new_users', (select count(*) from auth.users, since where created_at > since.t),
    'active_users', (select count(distinct user_id) from use_it_up_ai_usage, since where day >= since.t::date and action in ('scan', 'recipe')),
    'signed_in', (select count(*) from auth.users, since where last_sign_in_at > since.t),
    'tickets', (select coalesce(sum(calls), 0) from use_it_up_ai_usage, since where day >= since.t::date and action in ('scan', 'recipe')),
    'tickets_today', (select coalesce(sum(calls), 0) from use_it_up_ai_usage where day = (now() at time zone 'UTC')::date and action in ('scan', 'recipe')),
    'scans', (select coalesce(sum(calls), 0) from use_it_up_ai_usage, since where day >= since.t::date and action = 'scan'),
    'recipes', (select coalesce(sum(calls), 0) from use_it_up_ai_usage, since where day >= since.t::date and action = 'recipe'),
    'checks', (select coalesce(sum(calls), 0) from use_it_up_ai_usage, since where day >= since.t::date and action = 'scan_gate'),
    'limit_hits', (select count(*) from use_it_up_ai_usage, since where day >= since.t::date and ((action in ('scan', 'recipe') and calls >= 20) or (action = 'scan_gate' and calls >= 60))),
    'items', (select count(*) from fridge_items),
    'reports_open', (select count(*) from expired_bug_reports where status in ('new', 'investigating')),
    'reports_new', (select count(*) from expired_bug_reports where status = 'new'),
    'safety_open', (select count(*) from safety_events where decision = 'block' and reviewed_at is null),
    'per_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'value', (select coalesce(sum(calls), 0) from use_it_up_ai_usage where day = d::date and action in ('scan', 'recipe')))) order by d), '[]'::jsonb)
                from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d)
  );
$$;

create or replace function public.moreeh_insights(p_days integer default 30)
returns jsonb language sql stable security definer set search_path = public as $$
  with since as (select (now() - make_interval(days => greatest(1, least(p_days, 365))))::date t),
  u as (select a.* from use_it_up_ai_usage a, since where a.day >= since.t)
  select jsonb_build_object(
    'days', p_days,
    'tickets', (select coalesce(sum(calls), 0) from u where action in ('scan', 'recipe')),
    'by_action', (select coalesce(jsonb_object_agg(action, calls), '{}'::jsonb) from (select action, sum(calls) calls from u group by 1) x),
    'users', (select count(distinct user_id) from u where action in ('scan', 'recipe')),
    'active_days', (select count(distinct (user_id, day)) from u where action in ('scan', 'recipe')),
    'limit_hits', (select coalesce(jsonb_object_agg(action, n), '{}'::jsonb) from (select action, count(*) n from u where (action in ('scan', 'recipe') and calls >= 20) or (action = 'scan_gate' and calls >= 60) group by 1) x),
    'per_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date,
          'scan', (select coalesce(sum(calls), 0) from use_it_up_ai_usage where day = d::date and action = 'scan'),
          'recipe', (select coalesce(sum(calls), 0) from use_it_up_ai_usage where day = d::date and action = 'recipe')) order by d), '[]'::jsonb)
        from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d),
    'top_users', (select coalesce(jsonb_agg(x order by x.tickets desc), '[]'::jsonb) from (select au.email, sum(u.calls) filter (where u.action in ('scan', 'recipe')) tickets, sum(u.calls) filter (where u.action = 'scan') scans, sum(u.calls) filter (where u.action = 'recipe') recipes, count(distinct u.day) days
        from u join auth.users au on au.id = u.user_id group by 1 order by 2 desc nulls last limit 10) x),
    'users_total', (select count(*) from auth.users),
    'never_used', (select count(*) from auth.users au where not exists (select 1 from use_it_up_ai_usage a where a.user_id = au.id and a.action in ('scan', 'recipe'))),
    'categories', (select coalesce(jsonb_agg(x order by x.n desc), '[]'::jsonb) from (select category, count(*) n from fridge_items group by 1) x)
  );
$$;

create or replace function public.moreeh_users(p_q text default '', p_filter text default 'all')
returns jsonb language sql stable security definer set search_path = public as $$
  with u as (
    select u.id, u.email, u.created_at, u.last_sign_in_at, u.banned_until, p.display_name,
      (select count(*) from fridge_items i where i.user_id = u.id) items,
      (select coalesce(sum(calls), 0) from use_it_up_ai_usage a where a.user_id = u.id and a.action in ('scan', 'recipe')) tickets,
      (select coalesce(sum(calls), 0) from use_it_up_ai_usage a where a.user_id = u.id and a.action = 'scan') scans,
      (select coalesce(sum(calls), 0) from use_it_up_ai_usage a where a.user_id = u.id and a.action = 'recipe') recipes,
      (select max(day) from use_it_up_ai_usage a where a.user_id = u.id) last_use,
      (select count(*) from expired_bug_reports b where b.user_id = u.id) reports
    from auth.users u left join expired_profiles p on p.user_id = u.id
    where coalesce(p_q, '') = '' or u.email ilike '%' || p_q || '%' or p.display_name ilike '%' || p_q || '%' or u.id::text = p_q)
  select jsonb_build_object(
    'summary', jsonb_build_object('users', (select count(*) from auth.users), 'new_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'active_30d', (select count(distinct user_id) from use_it_up_ai_usage where day >= (now() - interval '30 days')::date and action in ('scan', 'recipe')),
      'tickets_30d', (select coalesce(sum(calls), 0) from use_it_up_ai_usage where day >= (now() - interval '30 days')::date and action in ('scan', 'recipe')),
      'reports_open', (select count(*) from expired_bug_reports where status in ('new', 'investigating'))),
    'users', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from u
      where p_filter = 'all' or (p_filter = 'new' and created_at > now() - interval '7 days') or (p_filter = 'active' and last_use >= (now() - interval '30 days')::date)
         or (p_filter = 'suspended' and banned_until > now()) or (p_filter = 'reported' and reports > 0)
      order by created_at desc limit 300) x), '[]'::jsonb));
$$;

create or replace function public.moreeh_user(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'user', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at, 'banned_until', u.banned_until, 'name', p.display_name)
             from auth.users u left join expired_profiles p on p.user_id = u.id where u.id = p_id),
    'items', (select count(*) from fridge_items where user_id = p_id),
    'ai', (select coalesce(jsonb_agg(x order by x.calls desc), '[]'::jsonb) from (select action, sum(calls) calls, max(day) last_day, count(distinct day) days from use_it_up_ai_usage where user_id = p_id group by 1) x),
    'today', (select coalesce(jsonb_object_agg(action, calls), '{}'::jsonb) from use_it_up_ai_usage where user_id = p_id and day = (now() at time zone 'UTC')::date),
    'history', (select coalesce(jsonb_agg(x order by x.day desc), '[]'::jsonb) from (select day, sum(calls) filter (where action = 'scan') scans, sum(calls) filter (where action = 'recipe') recipes, sum(calls) filter (where action = 'scan_gate') checks
        from use_it_up_ai_usage where user_id = p_id group by 1 order by 1 desc limit 30) x),
    'reports', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (select id, description, status, admin_note, created_at from expired_bug_reports where user_id = p_id) x),
    'safety', (select count(*) from safety_events where user_id = p_id and decision = 'block'),
    'notes', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (select note, admin_email, created_at from admin_notes where user_id = p_id) x)
  );
$$;
revoke all on function public.moreeh_overview(integer), public.moreeh_insights(integer), public.moreeh_users(text, text), public.moreeh_user(uuid) from public, anon, authenticated;
grant execute on function public.moreeh_overview(integer), public.moreeh_insights(integer), public.moreeh_users(text, text), public.moreeh_user(uuid) to service_role;
