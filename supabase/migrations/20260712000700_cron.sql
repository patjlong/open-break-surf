-- 0007 cron: pg_cron + pg_net drive the ingest tick every 15 minutes.
-- Config (site URL + CRON_SECRET) lives in a service-role-only table so the
-- schedule works identically on local and hosted Supabase. If config is absent
-- the tick function no-ops - safe before first deploy.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.app_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.app_config enable row level security;
-- no policies: service role only.

create or replace function public.invoke_ingest_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  site_url text;
  secret text;
begin
  select value into site_url from public.app_config where key = 'site_url';
  select value into secret from public.app_config where key = 'cron_secret';
  if site_url is null or secret is null then
    return; -- not configured yet
  end if;
  perform net.http_post(
    url := site_url || '/api/ingest/tick',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || secret,
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end;
$$;

select cron.schedule('ob-ingest-tick', '*/15 * * * *', 'select public.invoke_ingest_tick()');
