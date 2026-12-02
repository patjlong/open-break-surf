-- 0003 alerts: alert_rules, alert_events, push_subscriptions

create table public.alert_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  spot_id uuid not null references public.spots(id) on delete cascade,
  mode text not null default 'custom' check (mode in
    ('beginner', 'improver', 'performance', 'custom')),
  min_wave_ft numeric(4,1),
  max_wave_ft numeric(4,1),
  min_period_s numeric(4,1),
  max_wind_kt numeric(4,1),
  wind_dirs text[] not null default '{}', -- e.g. {offshore, glassy}
  channels text[] not null default '{push}' check (channels <@ array['push', 'email']),
  cooldown_hours smallint not null default 12 check (cooldown_hours between 1 and 168),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index alert_rules_user_idx on public.alert_rules (user_id);
create index alert_rules_active_idx on public.alert_rules (spot_id) where is_active;

create table public.alert_events (
  id bigint generated always as identity primary key,
  rule_id uuid not null references public.alert_rules(id) on delete cascade,
  fired_at timestamptz not null default now(),
  window_start timestamptz,
  window_end timestamptz,
  payload jsonb,
  channel text not null check (channel in ('push', 'email')),
  -- 'rule_id:yyyy-mm-dd:window-bucket' - the dedupe/cooldown mechanism
  dedupe_key text not null unique
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.alert_rules enable row level security;
alter table public.alert_events enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "alert rules own all" on public.alert_rules
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- events are written by the service-role evaluator only; owners can read theirs
create policy "alert events own read" on public.alert_events
  for select using (
    rule_id in (select id from public.alert_rules where user_id = (select auth.uid()))
  );

create policy "push subs own all" on public.push_subscriptions
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
