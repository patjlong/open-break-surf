# Reflection

## Skills applied

- Next.js 16 App Router and React 19, with server components for the forecast and a small client surface for auth, settings, and the session recorder.
- TypeScript in strict mode, with Zod checks on every upstream payload before it becomes a forecast row.
- Supabase Postgres, Auth, Storage, row level security, and `pg_cron` plus `pg_net` for the 15-minute ingest tick.
- A pure scoring module (`src/lib/scope`) with a version stamp, no I/O, and Vitest cases for flat days, blown-out wind, missing tide data, and skill-gated hazard caps.
- Tailwind CSS 4 for the marketing pages, the logged-in forecast, and the shop TV layout.
- Recorded Open-Meteo, NDBC, CO-OPS, and NWS responses as parser fixtures, including a corrupted-payload case.

## What I learned

- A weighted average cannot say "this one thing ruins the session." Swell under 20 or wind under 25 now caps the total near that component, after the weights are applied.
- On this beach a red swim flag often means high surf with swimmers out of the water. Treating the flag as a universal penalty would hide good surf from people who can handle it. The safety lane uses National Weather Service statements instead, and a cap can only lower the score.
- Confidence has to stay separate from the 0-100 score. A stale buoy should read as "I am less sure," not as "the waves got worse."
- Quiet hours taught me a dedupe bug. Writing the alert event while the user was in quiet hours left a key that blocked the same window later. The evaluator now waits without writing the row, and a test locks that in.
- I first let page views call the weather APIs. That would have made every visitor a client of NOAA and Open-Meteo. Ingest is the only writer now. Pages read the cache and keep the last good payload when a source fails.

## Real-world use and career relevance

Swell Scope is a small version of a governed decision. The result carries an engine version, the component numbers, the weights actually used, a written reason when a cap applies, and a confidence score with its own reasons. That is the same shape I want when a model or a rules engine affects a person: you can see the inputs, the version, and why a safety rule overrode the average.

The feed side is a data pipeline. Public sources arrive on different clocks, some fields go missing, and the product has to degrade without inventing a number. Provenance on each variable is how a reader checks the work.

The security side is row level security. The browser holds the anon key. Session notes and voice memos stay on the owner. The service role is limited to ingest, alerts, and the billing webhook. That split is the same habit as keeping an automation identity out of user data.

I directed the design and the controls. AI coding assistants, including Claude Code and Codex, helped implement and review the code.
