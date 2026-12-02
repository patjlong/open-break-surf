import type { SpotConfig } from "@/lib/scope/types";

/**
 * Typed mirror of supabase/seed.sql - keep the two in sync (seed is the DB
 * source of truth; this exists so the engine and UI never need a DB round-trip
 * for static spot metadata).
 */
export const SPOTS: SpotConfig[] = [
  {
    slug: "first-street-jetty",
    name: "1st Street Jetty",
    facingDeg: 100,
    swellWindowMinDeg: 30,
    swellWindowMaxDeg: 170,
    idealTideMinFt: 0.5,
    idealTideMaxFt: 3.0,
  },
  {
    slug: "croatan-jetty",
    name: "Croatan Jetty",
    facingDeg: 100,
    swellWindowMinDeg: 30,
    swellWindowMaxDeg: 170,
    idealTideMinFt: 0.5,
    idealTideMaxFt: 3.0,
  },
  {
    slug: "croatan-beach",
    name: "Croatan Beach",
    facingDeg: 100,
    swellWindowMinDeg: 30,
    swellWindowMaxDeg: 170,
    idealTideMinFt: 1.0,
    idealTideMaxFt: 3.5,
  },
  {
    slug: "sandbridge",
    name: "Sandbridge",
    facingDeg: 95,
    swellWindowMinDeg: 30,
    swellWindowMaxDeg: 170,
    idealTideMinFt: 1.0,
    idealTideMaxFt: 3.5,
  },
];

export function getSpot(slug: string): SpotConfig | undefined {
  return SPOTS.find((s) => s.slug === slug);
}
