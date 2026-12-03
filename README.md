# Open Break Surf

A Virginia Beach surf forecast that shows its work: public ocean data in, a versioned 0-100 Swell Scope score out, with the source and freshness of each number still attached.

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6) ![License](https://img.shields.io/badge/license-MIT-238636)

![Marketing homepage for Open Break Surf. The frame on the right is the app's own media placeholder, not a live forecast.](docs/marketing-home.png)

![Sources page. Each feed is named, with a path back to the agency that published it.](docs/sources.png)

[Read the reflection](REFLECTION.md) · [Scoring notes](docs/scoring.md) · [Data sources](docs/data-sources.md)

## What it does

- Forecasts four Virginia Beach spots (1st Street Jetty, Croatan Jetty, Croatan Beach, Sandbridge) from Open-Meteo, NDBC buoy 44014, NOAA CO-OPS tides, and National Weather Service alerts.
- Scores each hour from 0 to 100 with Swell Scope, engine `scope-v1.0`, and shows swell, wind, and tide separately.
- Lowers that score for real hazards, by skill level. A cap never raises a bad day.
- Keeps a private session log, quiver, and alerts behind Supabase Auth and row level security.
- Offers a no-login TV view for a shop screen. Cameras stay off until someone has permission to show them.

## Why I built it

I wanted a local forecast I could check. A single surf score is useless if you cannot see whether it came from the buoy, the model, or a safety rule. Open Break keeps those pieces separate and names the public feed for each one.

I directed the design and the controls, including the rule that a swim flag by itself never changes the score. AI coding assistants (Claude Code and Codex) helped implement the code.

## How I build with AI

I do not build with a single coding assistant. I combine and orchestrate several, including Claude Code, Codex, Gemini through Antigravity, Grok, local Qwen models and other open source tools, because not every tool fits every project.

Tools with a recorded role on Open Break Surf:

- Claude Code (Claude Fable 5) led architecture, the Swell Scope engine, integration and worktree re-verification, while fresh Claude reviewers and skeptic agents checked two pre-launch review rounds.
- Codex CLI (`gpt-5.6-sol`) built the 11 work packages with `npm run verify` checks.
- Local Llama 3.2 drafted about 510 copy candidates for best-of-N selection, and fresh reviewers screened them.
- Lovable made an earlier build that I later replaced, and OpenAI `gpt-image` (alongside Higgsfield and Gemini candidates) produced the Jetty Badge logo.
- Supabase MCP applied the cloud schema, and vetted agent skills (`supabase`, `vitest`, `playwright`, `shadcn`, `nextjs-pwa`) supported the build.

This portfolio copy was reviewed by Gemini through Antigravity and leak-screened by Claude Code, with me directing and approving.

## Architecture

Pages never call Open-Meteo, NOAA, or the NWS. A cron tick fetches, the cache stores the payload, and the scorer is a pure function.

```mermaid
flowchart LR
  subgraph feeds [Public feeds]
    OM[Open-Meteo]
    BUOY[NDBC 44014]
    TIDE[NOAA CO-OPS]
    NWS[NWS alerts and surf zone]
  end
  CRON[pg_cron every 15 min] --> TICK["POST /api/ingest/tick"]
  feeds --> TICK
  TICK --> CACHE[(forecast_cache)]
  CACHE --> BUNDLE[Bundle with per-variable provenance]
  BUNDLE --> SCOPE["Swell Scope scope-v1.0"]
  SCOPE --> APP[Forecast, alerts, TV]
```

| Piece | Role |
| --- | --- |
| `src/lib/sources` | Fetch and parse each feed. Zod checks the payload. Only the ingest tick calls these. |
| `src/lib/forecast/bundle.ts` | Merges cache rows into one spot bundle and a provenance list (source, agency, fetched time, staleness). |
| `src/lib/scope` | Pure scorer. No clock reads and no network. Every result includes `engineVersion`. |
| `src/app` | Marketing pages, logged-in forecast, session log, and `/tv`. |
| `supabase/migrations` | Postgres schema, row level security, storage policies for voice memos, and the cron job. |
| `src/lib/supabase/admin.ts` | Service-role client. Used only by ingest, alerts, and the Stripe webhook. |

## How it works

Swell Scope is the part worth reading. It is deterministic: the same bundle, spot, surfer, and timestamp always produce the same result. Default weights are swell 0.50, wind 0.30, tide 0.20. If tide data is missing, the remaining weights are scaled to 1. Two gates sit outside the average, because a mean can hide a ruined factor: swell under 20 caps the total near the swell score, and wind under 25 does the same for a blown-out face.

Safety runs after that and can only cap or annotate. A Rip Current Statement caps a beginner at 35 and an intermediate surfer at 55. An advanced surfer still sees the hazard chip, and the score stays where the waves put it. A hurricane warning or sustained wind above 35 kt caps everyone at 25. A swim flag alone never moves the number. Hazard times are honored, so an expired statement does not cap tomorrow.

Confidence is a second number. It starts at 100 and drops for a stale buoy, a stale model, stale alerts, days of forecast horizon, or a model that disagrees with the buoy. The surf score does not absorb those penalties.

The full tables are in [docs/scoring.md](docs/scoring.md).

### Worked example

This is the clean-day fixture in `tests/scope/engine.test.ts` ("scores a clean chest-high offshore day above 70"), run through `scoreSpot` for 1st Street Jetty at `2026-07-12T12:00:00Z`. The spot faces 100 degrees, likes swell from 30 to 170, and an ideal tide of 0.5 to 3.0 ft. The anonymous default surfer is intermediate.

Inputs at that hour:

| Input | Fixture value | Provenance on the bundle |
| --- | --- | --- |
| Primary swell | 0.9 m, 9 s, 110 degrees | `open-meteo-marine`, Open-Meteo, fresh |
| Wind | 3.5 m/s from 280 degrees (offshore) | weather fields travel with the hourly forecast |
| Tide | curve around the spot's ideal window | station `8638863` |
| Buoy 44014 | none | confidence says so |
| Hazards | none | `nws-alerts`, NWS AKQ, fresh |

Engine `scope-v1.0` returned:

- Swell 100, wind 92, tide 100.
- Composite `0.50 * 100 + 0.30 * 92 + 0.20 * 100 = 97.6`, rounded to **98**.
- No cap.
- Confidence 90, high. Reason: "No live buoy observation available to verify the model."
- The explanation starts: "waist-high 9s ESE swell, light offshore wind (W 7 kt); tide 1.1 ft and rising - right in this spot's window." It then appends a best-window phrase.

The same weather with a beginner and an active Rip Current Statement scores **35**. The cap reason is stored on the result: "Capped at 35 for your skill level - a Rip Current Statement is active, not because the waves are bad." The test asserts the cap is at most 35 and that the reason mentions skill level. I printed this run with the fixture builders from that test file.

The fixture week is good at every hour, so the best window runs from `2026-07-12T12:00:00Z` through `2026-07-19T11:00:00Z` with average 98. Because the start and end fall on different Eastern Time dates, the explanation appends `Best window Jul 12, 8 AM-Jul 19, 7 AM ET.` (same-day windows print clock times only).

## Quickstart

Prerequisites: Node.js 22 and npm. I used Node v22.22.2 and npm 10.9.7.

```powershell
npm ci
npm test
```

A production build also ran with placeholder Supabase values and no database listening:

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321"
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = "replace-with-anon-key"
$env:SUPABASE_SERVICE_ROLE_KEY = "replace-with-service-role-key"
$env:NEXT_PUBLIC_SITE_URL = "http://localhost:3000"
$env:CRON_SECRET = "replace-with-long-random-string"
npm run build
```

Build result: `npm run build` exited 0 on Next.js 16.2.10. The TypeScript check finished, and 20 pages were generated, including the static marketing pages and `/tv`. No database was running.

To serve live conditions you need Docker and the Supabase CLI. Copy `.env.example` to `.env.local`, run `npx supabase start`, and paste the local URL and keys it prints. Then `npm run dev` and open `http://localhost:3000`. I did not start Docker or a hosted Supabase project. Marketing pages render without data. Forecast pages show the engine's empty-cache result until ingest has run.

`/api/ingest/tick` will not call upstream feeds until `CRON_SECRET` matches and `NWS_USER_AGENT` is a real contact string. The example file uses `contact@example.com` on purpose.

## Tests

```powershell
npm test
```

Vitest 4.1.10: 17 files, 92 tests, including `tests/scope/engine.test.ts` and the parser tests against files in `tests/fixtures/`. Note: `tests/alerts/evaluate.test.ts` dynamically imports `@/lib/alerts/evaluate` inside test cases and can occasionally hit Vitest's 5s default timeout under heavy CPU load.

Live ingest, auth flows, and the Playwright e2e suite (`npm run test:e2e`) were not run in this export. The auth spec requires a local Supabase at `http://127.0.0.1:54321` and reads `.env.local`, which is not in this repo.

## Project status and limitations

The app is built for a soft launch: forecasts, accounts, sessions, alerts, and a TV view. Stripe billing is behind `NEXT_PUBLIC_BILLING_ENABLED=false` until logged sessions can be compared with stored scores. That comparison is not done. I am not claiming an accuracy rate.

Four spots are seeded. Webcam rows exist and stay inactive until a person has permission to embed them. Voice transcription defaults to `disabled`. Open-Meteo data is CC BY 4.0 and the project attributes Open-Meteo.com. Their free tier is non-commercial.

An empty database does not invent surf. The scorer returns 0 with low confidence when no hour is within two hours of the requested time.

## Repo layout

```
src/         Next.js app, scoring engine, ingest, Supabase clients
supabase/    SQL migrations, local config, seed
tests/       Vitest tests, Playwright specs, recorded fixtures
scripts/     Fixture recorder, VAPID key helper, RLS check
docs/        Scoring, sources, architecture, ops notes
public/      Mark, icons, Open Graph image
```
