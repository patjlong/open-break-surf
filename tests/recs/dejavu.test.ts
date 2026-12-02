import { describe, expect, it } from "vitest";
import { findSimilarSessions } from "@/lib/recs/dejavu";
import type { DejaVuCurrent, SessionRow } from "@/lib/recs/types";

function current(): DejaVuCurrent {
  return {
    bundle: {
      hour: {
        waveHeightM: 1,
        wavePeriodS: 10,
        waveDirectionDeg: 90,
        windSpeedMs: 4,
        windDirectionDeg: 270,
      },
      tideState: { nearestPoint: { heightFt: 2 } },
    },
    scope: { components: { swell: 82, wind: 90, tide: 75 } },
  };
}

function session(id: string, overrides: {
  height?: number | null;
  period?: number | null;
  swellDirection?: number | null;
  windSpeed?: number | null;
  windDirection?: number | null;
  tide?: number | null;
  scores?: { swell: number | null; wind: number | null; tide: number | null };
} = {}): SessionRow {
  return {
    id,
    wave_quality: id === "near" ? 5 : 2,
    conditions_snapshot: {
      bundleSummary: {
        hour: {
          waveHeightM: overrides.height === undefined ? 1.05 : overrides.height,
          wavePeriodS: overrides.period === undefined ? 10 : overrides.period,
          waveDirectionDeg: overrides.swellDirection === undefined ? 92 : overrides.swellDirection,
          windSpeedMs: overrides.windSpeed === undefined ? 4.2 : overrides.windSpeed,
          windDirectionDeg: overrides.windDirection === undefined ? 272 : overrides.windDirection,
        },
        tideState: { nearestPoint: { heightFt: overrides.tide === undefined ? 2.1 : overrides.tide } },
      },
      scope: { components: overrides.scores ?? { swell: 80, wind: 88, tide: 76 } },
    },
  };
}

describe("findSimilarSessions", () => {
  it("ranks a near-identical day above a different day", () => {
    const far = session("far", {
      height: 2.8,
      period: 5,
      swellDirection: 260,
      windSpeed: 14,
      windDirection: 260,
      tide: 5.5,
      scores: { swell: 20, wind: 15, tide: 25 },
    });
    const matches = findSimilarSessions(current(), [far, session("near")]);
    expect(matches.map((match) => match.sessionId)).toEqual(["near", "far"]);
    expect(matches[0].similarity).toBeGreaterThan(matches[1].similarity);
    expect(matches[0].waveQuality).toBe(5);
    expect(matches[0].whySimilar).toMatch(/same size/);
  });

  it("returns at most three matches", () => {
    const matches = findSimilarSessions(current(), [session("a"), session("b"), session("c"), session("d")]);
    expect(matches).toHaveLength(3);
  });

  it("returns an empty array for empty or unusable history", () => {
    expect(findSimilarSessions(current(), [])).toEqual([]);
    expect(findSimilarSessions(current(), [{ id: "missing", conditions_snapshot: null }])).toEqual([]);
  });

  it("handles angular directions across north", () => {
    const northCurrent = current();
    if ("hour" in northCurrent.bundle && northCurrent.bundle.hour) northCurrent.bundle.hour.waveDirectionDeg = 359;
    const acrossNorth = session("across", { swellDirection: 1 });
    expect(findSimilarSessions(northCurrent, [acrossNorth])[0].similarity).toBeGreaterThan(0.9);
  });
});
