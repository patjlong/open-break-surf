-- 0008 council fixes (Wave A review):
-- 1. Atomic ingest lock: unique partial index makes the tick claim race-free
--    (insert wins or hits 23505; no check-then-insert TOCTOU).
create unique index ingest_runs_active_tick_idx
  on public.ingest_runs (source)
  where (source = 'tick' and finished_at is null);

-- 2. scope_scores cannot double-insert for the same spot+hour.
create unique index scope_scores_spot_hour_idx
  on public.scope_scores (spot_id, for_time);

-- 3. Durable transcription quota ledger: rows survive session/memo deletion,
--    closing the delete-to-refund bypass. Insert-only for owners (no update or
--    delete policies); seconds are server-computed with a file-size floor.
create table public.transcription_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  memo_id uuid not null unique,
  seconds integer not null check (seconds > 0),
  created_at timestamptz not null default now()
);
create index transcription_ledger_user_created_idx
  on public.transcription_ledger (user_id, created_at);

alter table public.transcription_ledger enable row level security;
create policy "ledger own read" on public.transcription_ledger
  for select using ((select auth.uid()) = user_id);
create policy "ledger own insert" on public.transcription_ledger
  for insert with check ((select auth.uid()) = user_id);
