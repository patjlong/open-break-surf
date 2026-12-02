-- 0004 partners: webcams registry + partners
-- Webcams ship inactive with permission_status 'pending'; nothing renders on /tv
-- until an admin flips is_active after permission is confirmed (legality gate).

create table public.webcams (
  id uuid primary key default gen_random_uuid(),
  spot_id uuid references public.spots(id) on delete set null,
  name text not null,
  provider text not null, -- surfchex | youtube | hotel | partner | other
  embed_type text not null check (embed_type in ('iframe', 'youtube', 'hls', 'image', 'link')),
  embed_url text,
  source_page_url text not null,
  attribution text not null, -- rendered on every TV rotation slide showing this cam
  permission_status text not null default 'pending' check (permission_status in
    ('official-embed', 'written-permission', 'pending', 'denied')),
  is_active boolean not null default false,
  sort_order smallint not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'shop' check (kind in ('shop', 'advertiser')),
  website text,
  logo_path text,
  tv_enabled boolean not null default false,
  contact_email text,
  status text not null default 'pending' check (status in ('pending', 'active', 'paused')),
  created_at timestamptz not null default now()
);

alter table public.webcams enable row level security;
alter table public.partners enable row level security;

create policy "webcams public read active" on public.webcams
  for select using (is_active);
create policy "partners public read active" on public.partners
  for select using (status = 'active');
-- writes: service role only (admin flows).
