-- 0002 users: profiles, user_settings, quiver_items, sessions, voice_memos
-- Everything here is per-user private under RLS.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  skill_level text not null default 'intermediate'
    check (skill_level in ('beginner', 'intermediate', 'advanced')),
  home_spot_id uuid references public.spots(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  scope_weights jsonb not null default '{"swell": 0.5, "wind": 0.3, "tide": 0.2}',
  units text not null default 'imperial' check (units in ('imperial', 'metric')),
  quiet_start smallint check (quiet_start between 0 and 23),
  quiet_end smallint check (quiet_end between 0 and 23),
  email_digest boolean not null default false,
  digest_hour smallint not null default 6 check (digest_hour between 0 and 23),
  updated_at timestamptz not null default now()
);

create table public.quiver_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('board', 'wetsuit', 'accessory')),
  label text not null,
  board_type text check (board_type in
    ('shortboard', 'fish', 'funboard', 'longboard', 'groveler', 'gun', 'soft-top')),
  length_in numeric(5,1),
  volume_l numeric(5,1),
  wetsuit_thickness_mm text, -- e.g. '4/3', '3/2', '5/4 hooded'
  accessory_type text check (accessory_type in ('boots', 'gloves', 'hood')),
  size text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index quiver_items_user_idx on public.quiver_items (user_id);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  spot_id uuid not null references public.spots(id),
  started_at timestamptz not null,
  duration_min smallint check (duration_min > 0),
  wave_quality smallint check (wave_quality between 1 and 5),
  crowd smallint check (crowd between 1 and 5),
  board_id uuid references public.quiver_items(id) on delete set null,
  rec_followed boolean,
  rec_accurate smallint check (rec_accurate between 1 and 5),
  notes text,
  -- frozen SpotForecastBundle + scope output at log time; the Deja Vu corpus
  conditions_snapshot jsonb,
  created_at timestamptz not null default now()
);
create index sessions_user_started_idx on public.sessions (user_id, started_at desc);

create table public.voice_memos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.sessions(id) on delete cascade,
  storage_path text not null, -- '{user_id}/{memo_id}.webm'
  duration_sec smallint,
  status text not null default 'uploaded' check (status in
    ('uploaded', 'transcribing', 'done', 'failed', 'quota_exceeded')),
  transcript text,
  created_at timestamptz not null default now()
);
create index voice_memos_user_idx on public.voice_memos (user_id);
create index voice_memos_session_idx on public.voice_memos (session_id);

-- auto-create profile + settings on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  insert into public.user_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.quiver_items enable row level security;
alter table public.sessions enable row level security;
alter table public.voice_memos enable row level security;

create policy "profiles own read" on public.profiles
  for select using ((select auth.uid()) = id);
create policy "profiles own update" on public.profiles
  for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "settings own read" on public.user_settings
  for select using ((select auth.uid()) = user_id);
create policy "settings own update" on public.user_settings
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "quiver own all" on public.quiver_items
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "sessions own all" on public.sessions
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "memos own all" on public.voice_memos
  for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
