import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseNdbc } from "@/lib/sources/ndbc";

describe("NDBC parser", () => {
  it("parses fixed-width observations and MM as null", () => {
    const result = parseNdbc(readFileSync("tests/fixtures/ndbc-44014-txt.txt", "utf8"), readFileSync("tests/fixtures/ndbc-44014-spec.txt", "utf8"));
    expect(result.ok).toBe(true); if (!result.ok) return;
    expect(result.data.station).toBe("44014"); expect(result.data.waveHeightM).toBe(0.8);
    expect(result.data.dominantPeriodS).toBeNull(); expect(result.data.swellHeightM).toBeNull();
    expect(result.data.waterTempC).toBe(27);
  });
  it("returns a typed error for truncated input", () => {
    const result = parseNdbc("#YY\n2026", "garbage"); expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.source).toBe("ndbc");
  });
});

