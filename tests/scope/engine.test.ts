import { describe, expect, it } from "vitest";
import { scoreSpot, normalizeWeights } from "@/lib/scope/engine";
import { ANON_USER, type ScopeUserContext, type SpotConfig } from "@/lib/scope/types";
import type {
  Hazard,
  HourlyForecast,
  SpotForecastBundle,
  SwellPartition,
} from "@/types/forecast";

// ---------- builders ----------

const SPOT: SpotConfig = {
  slug: "first-street-jetty",
  name: "1st Street Jetty",
  facingDeg: 100,
  swellWindowMinDeg: 30,
  swellWindowMaxDeg: 170,
  idealTideMinFt: 0.5,
  idealTideMaxFt: 3.0,
};

const NOW = new Date("2026-07-12T12:00:00Z");

const nullPartition: SwellPartition = { heightM: null, periodS: null, directionDeg: null };

function hour(time: Date, overrides: Partial<HourlyForecast> = {}): HourlyForecast {
  return {
    time: time.toISOString(),
    waveHeightM: 0.9,
    wavePeriodS: 9,
    waveDirectionDeg: 110,
    swellPrimary: { heightM: 0.9, periodS: 9, directionDeg: 110 },
    swellSecondary: nullPartition,
    windWave: nullPartition,
    swellPeakPeriodS: 10,
    seaSurfaceTempC: 24,
    windSpeedMs: 3.5, // ~7 kt
    windGustMs: 4.5,
    windDirectionDeg: 280, // offshore for facing 100
    airTempC: 27,
    weatherCode: 1,
    precipitationMm: 0,
    ...overrides,
  };
}

function hours(count: number, overrides: Partial<HourlyForecast> = {}): HourlyForecast[] {
  return Array.from({ length: count }, (_, i) =>
    hour(new Date(NOW.getTime() + i * 3600_000), overrides),
  );
}

function midIdealTides() {
  // gentle rising curve inside the ideal window around NOW
  const curve = Array.from({ length: 24 * 10 }, (_, i) => ({
    time: new Date(NOW.getTime() - 3600_000 + i * 6 * 60_000).toISOString(),
    heightFt: 1.5 + 0.5 * Math.sin((i / 240) * Math.PI * 4 - Math.PI / 2) + i * 0.001,
  }));
  return { station: "8638863", events: [], curve };
}

function bundle(overrides: Partial<SpotForecastBundle> = {}): SpotForecastBundle {
  return {
    spotSlug: SPOT.slug,
    generatedAt: NOW.toISOString(),
    hourly: hours(24 * 7),
    tides: midIdealTides(),
    buoyObs: null,
    hazards: [],
    surfZone: null,
    sun: [],
    waterTempC: 24,
    provenance: [
      { variable: "swell", source: "open-meteo-marine", agency: "Open-Meteo", fetchedAt: NOW.toISOString(), staleness: "fresh" },
      { variable: "hazards", source: "nws-alerts", agency: "NWS AKQ", fetchedAt: NOW.toISOString(), staleness: "fresh" },
    ],
    degraded: [],
    ...overrides,
  };
}

function ripStatement(): Hazard {
  return {
    id: "urn:oid:test-rip",
    event: "Rip Current Statement",
    severity: "Moderate",
    headline: "Rip Current Statement in effect until 8 PM",
    description: "Dangerous rip currents expected.",
    onset: new Date(NOW.getTime() - 3600_000).toISOString(),
    ends: new Date(NOW.getTime() + 8 * 3600_000).toISOString(),
    zones: ["VAZ098"],
  };
}

function highSurfAdvisory(): Hazard {
  return { ...ripStatement(), id: "urn:oid:test-hs", event: "High Surf Advisory", headline: "High Surf Advisory" };
}

const beginner: ScopeUserContext = { skillLevel: "beginner", weights: { swell: 0.5, wind: 0.3, tide: 0.2 } };
const advanced: ScopeUserContext = { skillLevel: "advanced", weights: { swell: 0.5, wind: 0.3, tide: 0.2 } };

// ---------- V3 fixture matrix ----------

describe("scope engine - condition quality", () => {
  it("scores a flat day under 30", () => {
    const b = bundle({
      hourly: hours(48, {
        waveHeightM: 0.15,
        swellPrimary: { heightM: 0.15, periodS: 10, directionDeg: 110 },
      }),
    });
    const r = scoreSpot(b, SPOT, ANON_USER, NOW);
    expect(r.score).toBeLessThan(30);
  });

  it("scores a blown-out onshore day under 30", () => {
    const b = bundle({
      hourly: hours(48, {
        swellPrimary: { heightM: 1.2, periodS: 5, directionDeg: 110 },
        windSpeedMs: 11, // ~21 kt
        windDirectionDeg: 100, // dead onshore
        windGustMs: 16,
      }),
    });
    const r = scoreSpot(b, SPOT, ANON_USER, NOW);
    expect(r.score).toBeLessThan(30);
  });

  it("scores a clean chest-high offshore day above 70", () => {
    const r = scoreSpot(bundle(), SPOT, ANON_USER, NOW);
    expect(r.score).toBeGreaterThan(70);
    expect(r.components.swell).toBeGreaterThan(70);
    expect(r.components.wind).toBeGreaterThan(85);
  });

  it("degrades short-period windswell vs same-size groundswell", () => {
    const ground = scoreSpot(bundle(), SPOT, ANON_USER, NOW);
    const wind = scoreSpot(
      bundle({ hourly: hours(48, { swellPrimary: { heightM: 0.9, periodS: 5, directionDeg: 110 } }) }),
      SPOT,
      ANON_USER,
      NOW,
    );
    expect(wind.score).toBeLessThan(ground.score);
  });
});

describe("scope engine - safety lane (the VB rules)", () => {
  it("caps beginners at 35 on a rip current statement, with the reason stated", () => {
    const b = bundle({ hazards: [ripStatement()] });
    const r = scoreSpot(b, SPOT, beginner, NOW);
    expect(r.score).toBeLessThanOrEqual(35);
    expect(r.capApplied).not.toBeNull();
    expect(r.capApplied!.reason).toMatch(/skill level/i);
    expect(r.explanation).toMatch(/rip current/i);
  });

  it("never caps advanced surfers on rip/high-surf alone, but always shows the chip", () => {
    const b = bundle({ hazards: [ripStatement(), highSurfAdvisory()] });
    const r = scoreSpot(b, SPOT, advanced, NOW);
    expect(r.capApplied).toBeNull();
    expect(r.score).toBeGreaterThan(70); // clean conditions stay attractive
    expect(r.hazards.length).toBeGreaterThanOrEqual(2);
    expect(r.hazards.some((h) => /rip current/i.test(h.event))).toBe(true);
  });

  it("caps beginners at 20 when rip AND high surf are both active", () => {
    const b = bundle({ hazards: [ripStatement(), highSurfAdvisory()] });
    const r = scoreSpot(b, SPOT, beginner, NOW);
    expect(r.score).toBeLessThanOrEqual(20);
  });

  it("caps intermediates at 55 on a rip statement", () => {
    const b = bundle({ hazards: [ripStatement()] });
    const r = scoreSpot(b, SPOT, ANON_USER, NOW);
    expect(r.score).toBeLessThanOrEqual(55);
    expect(r.capApplied).not.toBeNull();
  });

  it("caps EVERYONE at 25 on a hurricane warning", () => {
    const hurricane: Hazard = { ...ripStatement(), id: "t", event: "Hurricane Warning" };
    const r = scoreSpot(bundle({ hazards: [hurricane] }), SPOT, advanced, NOW);
    expect(r.score).toBeLessThanOrEqual(25);
    expect(r.capApplied).not.toBeNull();
  });

  it("caps EVERYONE at 25 in 35kt+ storm wind", () => {
    const b = bundle({ hourly: hours(48, { windSpeedMs: 19, windDirectionDeg: 280 }) });
    const r = scoreSpot(b, SPOT, advanced, NOW);
    expect(r.score).toBeLessThanOrEqual(25);
  });

  it("expired hazards do not cap (hazard window respected)", () => {
    const expired: Hazard = {
      ...ripStatement(),
      onset: new Date(NOW.getTime() - 10 * 3600_000).toISOString(),
      ends: new Date(NOW.getTime() - 2 * 3600_000).toISOString(),
    };
    const r = scoreSpot(bundle({ hazards: [expired] }), SPOT, beginner, NOW);
    expect(r.capApplied).toBeNull();
  });

  it("no NWS hazard means no cap - a swim flag alone never tanks the score", () => {
    const r = scoreSpot(bundle(), SPOT, beginner, NOW);
    expect(r.capApplied).toBeNull();
  });

  it("a cap can only lower, never raise, the score", () => {
    const flatAndHazardous = bundle({
      hourly: hours(48, { waveHeightM: 0.1, swellPrimary: { heightM: 0.1, periodS: 4, directionDeg: 110 } }),
      hazards: [ripStatement()],
    });
    const r = scoreSpot(flatAndHazardous, SPOT, beginner, NOW);
    expect(r.score).toBeLessThan(30); // stays flat-day bad, cap doesn't lift it to 35
  });
});

describe("scope engine - weights and degradation", () => {
  it("normalizes arbitrary user weights to sum 1", () => {
    const w = normalizeWeights({ swell: 2, wind: 1, tide: 1 });
    expect(w.swell + w.wind + w.tide).toBeCloseTo(1);
    expect(w.swell).toBeCloseTo(0.5);
  });

  it("falls back to defaults on degenerate weights", () => {
    const w = normalizeWeights({ swell: 0, wind: 0, tide: 0 });
    expect(w.swell).toBeCloseTo(0.5);
  });

  it("renormalizes over available components when tide data is missing", () => {
    const r = scoreSpot(bundle({ tides: null }), SPOT, ANON_USER, NOW);
    expect(r.components.tide).toBeNull();
    expect(r.score).toBeGreaterThan(70); // clean day still scores, no crash
  });

  it("returns a floor result instead of throwing when hourly data is empty", () => {
    const r = scoreSpot(bundle({ hourly: [] }), SPOT, ANON_USER, NOW);
    expect(r.score).toBe(0);
    expect(r.confidence.level).toBe("low");
  });
});

describe("scope engine - confidence", () => {
  it("drops confidence with a stale buoy and says why", () => {
    const fresh = scoreSpot(
      bundle({
        buoyObs: {
          station: "44014", time: NOW.toISOString(), waveHeightM: 0.9,
          dominantPeriodS: 9, averagePeriodS: 7, meanWaveDirectionDeg: 110,
          swellHeightM: 0.8, swellPeriodS: 9, swellDirection: "ESE",
          windWaveHeightM: 0.2, windWavePeriodS: 4, steepness: "SWELL", waterTempC: 24,
        },
      }),
      SPOT, ANON_USER, NOW,
    );
    const stale = scoreSpot(
      bundle({
        buoyObs: {
          station: "44014", time: new Date(NOW.getTime() - 6 * 3600_000).toISOString(),
          waveHeightM: 0.9, dominantPeriodS: 9, averagePeriodS: 7, meanWaveDirectionDeg: 110,
          swellHeightM: 0.8, swellPeriodS: 9, swellDirection: "ESE",
          windWaveHeightM: 0.2, windWavePeriodS: 4, steepness: "SWELL", waterTempC: 24,
        },
      }),
      SPOT, ANON_USER, NOW,
    );
    expect(stale.confidence.pct).toBeLessThan(fresh.confidence.pct);
    expect(stale.confidence.reasons.join(" ")).toMatch(/buoy/i);
  });

  it("penalizes model-vs-buoy disagreement", () => {
    const disagree = scoreSpot(
      bundle({
        buoyObs: {
          station: "44014", time: NOW.toISOString(), waveHeightM: 2.0, // model says 0.9
          dominantPeriodS: 9, averagePeriodS: 7, meanWaveDirectionDeg: 110,
          swellHeightM: 1.8, swellPeriodS: 9, swellDirection: "ESE",
          windWaveHeightM: 0.2, windWavePeriodS: 4, steepness: "SWELL", waterTempC: 24,
        },
      }),
      SPOT, ANON_USER, NOW,
    );
    expect(disagree.confidence.reasons.join(" ")).toMatch(/buoy reads/i);
  });

  it("decays confidence with forecast horizon", () => {
    const at = new Date(NOW.getTime() + 6 * 24 * 3600_000);
    const r = scoreSpot(bundle(), SPOT, ANON_USER, at, NOW);
    expect(r.confidence.pct).toBeLessThan(95);
    expect(r.confidence.reasons.join(" ")).toMatch(/days out/i);
  });
});

describe("scope engine - windows and output contract", () => {
  it("finds best windows on a good week and hazard days never win", () => {
    const r = scoreSpot(bundle(), SPOT, ANON_USER, NOW);
    expect(r.bestWindows.length).toBeGreaterThan(0);
    expect(r.bestWindows.length).toBeLessThanOrEqual(3);
    expect(r.bestWindows[0].avgScore).toBeGreaterThanOrEqual(60);
  });

  it("includes dates in the best-window sentence when start and end fall on different ET days", () => {
    const multiDay = scoreSpot(bundle(), SPOT, ANON_USER, NOW);
    expect(multiDay.explanation).toContain("Best window Jul 12, 8 AM-Jul 19, 7 AM ET.");

    const sameDayHours = hours(4).map((item) => item);
    const sameDay = scoreSpot(bundle({ hourly: sameDayHours }), SPOT, ANON_USER, NOW);
    expect(sameDay.explanation).toContain("Best window 8 AM-11 AM ET.");
  });

  it("stamps every result with the engine version and a nonempty explanation", () => {
    const r = scoreSpot(bundle(), SPOT, ANON_USER, NOW);
    expect(r.engineVersion).toBe("scope-v1.0");
    expect(r.explanation.length).toBeGreaterThan(20);
    expect(r.explanation).not.toMatch(/\u2014/); // no em dashes, house rule
  });

  it("is deterministic: same inputs, same output", () => {
    const a = scoreSpot(bundle(), SPOT, ANON_USER, NOW);
    const b = scoreSpot(bundle(), SPOT, ANON_USER, NOW);
    expect(a).toEqual(b);
  });
});
