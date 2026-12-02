<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes. APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# AGENTS.md - Open Break Surf

Conventions for every coding agent (Codex CLI, Claude subagents) working in this repo. Read fully before touching code. The Next.js warning above is real: this repo is Next 16.2 - check `node_modules/next/dist/docs/` when an API differs from what you expect.

## What this is

Open Break Surf: Virginia Beach surf forecasting + session logging app. "Know before you go." Free, transparent alternative to Surfline. The brand promise is OPEN DATA SOURCES: every number in the UI is attributed to the public agency/model/buoy/station/webcam it came from, with freshness.

Stack: Next.js 16 (App Router) + TypeScript strict + Tailwind v4 + shadcn/ui + Supabase (Postgres/Auth/Storage) + Vercel. Tests: Vitest (unit), Playwright (e2e). Charts: Recharts. PWA: Serwist.

## Commands

- `npm run dev` - dev server (do not leave running)
- `npm run verify` - typecheck + lint + test + build. MUST pass before you declare any task done.
- `npm run test` - vitest run
- `npm run typecheck` - tsc --noEmit
- `npx supabase start` / `npx supabase db reset` - local Supabase (Docker)

## Hard rules (non-negotiable)

1. **File ownership**: your task prompt lists the files/directories you own. Touch NOTHING outside them. Treat `supabase/migrations/**` and `src/lib/scope/**` as contracts: change them only together with their tests.
2. **No new dependencies** unless your task prompt explicitly allows the specific package.
3. **No em dashes** in any user-facing copy or docs. Plain hyphens or rewrite. (House rule.)
4. **Contrast**: never light gray text on white; secondary text on light backgrounds at ~7:1 (#4a5560 or darker). Dark theme is the app default; the same ratio applies inverted.
5. **Never fabricate data**: no invented surf stats, testimonials, or placeholder numbers that look real. Use obvious placeholders and flag them.
6. **Provenance is a feature**: any component that renders a forecast variable must be able to show its source + fetched_at (from `bundle.provenance`). Do not strip provenance fields when mapping data.
7. **Secrets**: only via env vars listed in `.env.example`. Never hardcode, never log. Service-role Supabase client (`src/lib/supabase/admin.ts`) may ONLY be imported in server-only code under `src/app/api/ingest/**`, `src/app/api/alerts/**`, `src/app/api/stripe/**`, and `src/lib/alerts/**`.
8. **RLS is the security model**: client code uses the anon client and relies on row-level security. Never work around RLS with service role for user-facing reads.
9. **Upstream APIs are precious**: nothing in the request path may call Open-Meteo/NOAA/NWS directly. All upstream fetches live in `src/lib/sources/**` and run only from the ingest tick. UI reads `forecast_cache` via the bundle.
10. **Errors degrade gracefully**: a missing/stale source shows last-good data with a staleness badge, never a blank screen or a 500.

## Code style

- TypeScript strict; no `any` unless justified with a comment; zod-validate every external payload at the boundary.
- Server components by default; `"use client"` only where interaction requires it.
- Named exports; colocate component-specific types; shared types in `src/types/`.
- Tailwind utility classes; shadcn/ui primitives from `src/components/ui/**` (do not modify primitives - wrap them).
- Units: store metric internally (meters, m/s, Celsius), convert at display per `user_settings.units` (default imperial: ft, kt, F) via `src/lib/utils/units.ts`.
- Times: store UTC, render in spot timezone (`America/New_York`) via date-fns.
- Tests colocated under `tests/`, fixtures in `tests/fixtures/` are recorded REAL API responses - never hand-edit them.

## Definition of done (every task)

1. Everything in your task's "Done when" list.
2. `npm run verify` passes cleanly.
3. No files changed outside your ownership list (`git status` to confirm).
4. New logic has tests; parsers have contract tests against fixtures including a corrupted-input case.
