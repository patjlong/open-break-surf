-- 0001 core: spots, forecast_cache, ingest_runs, marine_hazards, scope_scores
-- Public forecast data is world-readable (open-sources brand promise).
-- All writes go through the service role (no write policies for anon/authenticated).

create table public.spots (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  lat double precision not null,
  lon double precision not null,
  -- direction the shore faces, degrees true (VB oceanfront ~100 = ESE)
  facing_deg smallint not null check (facing_deg between 0 and 359),
  swell_window_min_deg smallint not null check (swell_window_min_deg between 0 and 359),
  swell_window_max_deg smallint not null check (swell_window_max_deg between 0 and 359),
  -- MLLW feet; scoring trapezoid shoulders sit +/- 1 ft outside this range
  ideal_tide_min_ft numeric(4,1) not null,
  ideal_tide_max_ft numeric(4,1) not null,
  bottom text not null default 'sand',
  ndbc_station text not null default '44014',
  coops_station text not null default '8638863',
  nws_zone text not null default 'VAZ098',
  nws_marine_zone text not null default 'ANZ656',
  nws_office text not null default 'AKQ',
  timezone text not null default 'America/New_York',
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.forecast_cache (
  id bigint generated always as identity primary key,
  spot_id uuid not null references public.spots(id) on delete cascade,
  source text not null check (source in (
    'open-meteo-marine', 'open-meteo-weather', 'ndbc', 'coops-predictions',
    'coops-obs', 'nws-alerts', 'nws-srf'
  )),
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'ok' check (status in ('ok', 'stale', 'error')),
  unique (spot_id, source)
);

create table public.ingest_runs (
  id bigint generated always as identity primary key,
  source text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  detail jsonb
);
create index ingest_runs_source_started_idx on public.ingest_runs (source, started_at desc);

create table public.marine_hazards (
  id text primary key, -- NWS alert id
  event text not null,
  severity text,
  headline text,
  description text,
  onset timestamptz,
  ends timestamptz,
  zones text[] not null default '{}',
  raw jsonb,
  fetched_at timestamptz not null default now()
);

create table public.scope_scores (
  id bigint generated always as identity primary key,
  spot_id uuid not null references public.spots(id) on delete cascade,
  for_time timestamptz not null,
  score smallint not null check (score between 0 and 100),
  components jsonb not null,
  confidence text not null check (confidence in ('high', 'medium', 'low')),
  engine_version text not null,
  created_at timestamptz not null default now()
);
create index scope_scores_spot_time_idx on public.scope_scores (spot_id, for_time desc);

alter table public.spots enable row level security;
alter table public.forecast_cache enable row level security;
alter table public.ingest_runs enable row level security;
alter table public.marine_hazards enable row level security;
alter table public.scope_scores enable row level security;

create policy "spots public read" on public.spots
  for select using (is_active);
create policy "forecast public read" on public.forecast_cache
  for select using (true);
create policy "hazards public read" on public.marine_hazards
  for select using (true);
create policy "scores public read" on public.scope_scores
  for select using (true);
-- ingest_runs: no policies; service role only.
