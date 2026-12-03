# Reflection

## Why I built it

I wanted a free forecast for the Virginia Beach breaks I surf, from 1st Street Jetty to Sandbridge. With a single score, I could never tell if a low number came from the swell, the wind, or a safety rule. Open Break Surf shows the swell, wind, and tide scores, names the public feeds behind them, and gives confidence its own number so a stale buoy reading is visible.

## What went wrong and what I did

My first build was a one-shot Next.js app that shipped broken. I retired it, tried Lovable, and then rebuilt the forecast as a standalone app so I could manage the deployment myself. Claude Code led the architecture and integration, and Codex built 11 work packages. Each package had to pass `npm run verify`, and the lead reran it in each worktree before merging.

Those checks still missed defects. Two review rounds confirmed 9 and then 7 before launch. I had each reviewer start fresh with one thing to check and a rubric written beforehand. A skeptic tried to disprove each finding that could block launch. One confirmed bug permanently swallowed quiet-hours alerts by saving a deduplication key before delivery. The evaluator now waits without writing that key, and a regression test covers the change.

I also tried local Llama 3.2 for alert copy. The build log records a batch of 100 candidates that read a good-surf alert as an evacuation warning. A fresh reviewer re-judged all 460 candidates in the larger set without using the model's self-scores. I kept local Llama for general prose and set the bar for templates and short interface copy at Sonnet tier or above.

A critic of the earlier plan flagged the missing backtest and the risks of publishing AI-written safety advice automatically. I made the scorer cap results for active hazards according to skill level. A swim flag by itself leaves the score alone. Tests also caught an inverted angle calculation and showed that a weighted average could hide a flat or blown-out day. Stripe billing stays off pending a comparison of stored scores with logged surf sessions.

## How I keep AI-written code honest

As a business information systems student without a computer science degree or deep technical training, I plan how the forecast and session log fit together by reading the code and Postgres schemas and drawing diagrams in UML. AI assistants wrote most of the app, and I did not fully review it line by line.

A script checked row-level security locally and passed all 25 checks. I entered the service-role key myself. The portfolio checkout records 92 Vitest tests, including scoring, alert, and feed-parser cases. The session comparison is still open, so I have a forecast I can inspect and an accuracy question I still need to answer.

## Skills applied

- Next.js 16 App Router and React 19, with server components for the forecast and a small client surface for auth, settings, and the session recorder.
- TypeScript in strict mode, with Zod checks on every upstream payload before it becomes a forecast row.
- Supabase Postgres, Auth, Storage, row level security, and `pg_cron` plus `pg_net` for the 15-minute ingest tick.
- A pure scoring module (`src/lib/scope`) with a version stamp, no I/O, and Vitest cases for flat days, blown-out wind, missing tide data, and skill-gated hazard caps.
- Tailwind CSS 4 for the marketing pages, the logged-in forecast, and the shop TV layout.
- Recorded Open-Meteo, NDBC, CO-OPS, and NWS responses as parser fixtures, including a corrupted-payload case.
