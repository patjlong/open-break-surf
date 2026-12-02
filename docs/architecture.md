# Architecture

Next.js 16 App Router + Supabase (Postgres/Auth/Storage) + Vercel. One repo: marketing at `/`, authed app under `/app`, public TV mode at `/tv`.

## Data flow (the only allowed path)

```
Open-Meteo / NDBC / CO-OPS / NWS          (upstream, precious, never user-facing)
        |
        v  every 15 min: pg_cron -> POST /api/ingest/tick (Bearer CRON_SECRET)
src/lib/sources/*  (pure fetch+parse, zod-validated)
        |
        v  upsert, one row per (spot_id, source)
forecast_cache  +  marine_hazards  +  scope_scores (hourly snapshot)
        |
        v  src/lib/forecast/bundle.ts  (merge -> SpotForecastBundle + provenance[])
UI pages / api/forecast/[slug] / api/tv/bundle   (CDN-cached, s-maxage)
        |
        v
src/lib/scope/*  (pure scoring engine, no I/O)
```

Rules the diagram implies:
- User requests NEVER trigger upstream fetches. The read path may fire a non-blocking self-heal refresh via the ingest lock when a source exceeds 2x cadence.
- `/tv` is ISR (`revalidate: 300`) + client rotation with jittered refetch of `/api/tv/bundle` (`s-maxage=120, stale-while-revalidate=600`). Zero user data in its HTML.
- Everything renders per-variable provenance from `bundle.provenance` - the open-sources brand promise.
- Graceful degradation: stale source = last-good data + staleness badge + lower Scope confidence, never a blank or a 500.

## Auth and security

- Supabase Auth; `src/middleware.ts` guards `/app` and refreshes sessions.
- RLS on every table; anon client for all user-facing reads/writes.
- Service-role client (`lib/supabase/admin.ts`) only inside api/ingest, api/alerts, api/stripe, lib/alerts.
- Voice memos: private bucket, `{user_id}/...` paths, owner-only storage policies.
- Billing feature-flagged off (`NEXT_PUBLIC_BILLING_ENABLED=false`) until score validation.

## Ownership map (hard boundaries)

| Area | Owner |
|---|---|
| supabase/migrations, src/lib/scope | Schema and scoring contracts. Change them with their tests. |
| src/lib/sources, src/lib/ingest, api/ingest, forecast/bundle.ts | WP-C1 |
| sessions/memos/quiver/settings API | WP-C2 |
| lib/alerts, api/alerts, api/push | WP-C3 |
| api/stripe, entitlements | WP-C4 |
| lib/recs (dejavu + gear) | WP-C5 |
| Serwist/PWA config | WP-C6 |
| (marketing) pages | WP-U1 |
| (app) shell, login, settings UI | WP-U2 |
| dashboard + spot pages + charts | WP-U3 |
| sessions + recorder UI | WP-U4 |
| /tv | WP-U5 |
