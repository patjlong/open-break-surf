import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCoopsObservations, parseCoopsPredictions } from "@/lib/sources/coops";
const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}`, "utf8")) as unknown;
describe("CO-OPS parsers", () => {
  it("parses hi/lo events and the six-minute curve", () => {
    const result = parseCoopsPredictions(fixture("coops-8638863-predictions.json"), fixture("coops-8638863-predictions-curve.json"));
    expect(result.ok).toBe(true); if (!result.ok) return;
    expect(result.data.events).toHaveLength(54); expect(result.data.events[0].type).toBe("L");
    expect(result.data.curve.length).toBeGreaterThan(400); expect(result.data.station).toBe("8638863");
  });
  it("normalizes observed Fahrenheit to Celsius", () => {
    const result = parseCoopsObservations(fixture("coops-8638610-water-temp.json"), fixture("coops-8638610-water-level.json"));
    expect(result.ok).toBe(true); if (!result.ok) return;
    expect(result.data.waterTempC).toBeCloseTo(28.222, 2); expect(result.data.waterLevelFt).toBe(1.063);
  });
  it("returns typed errors for corrupt inputs", () => {
    expect(parseCoopsPredictions({}, {}).ok).toBe(false); expect(parseCoopsObservations("garbage", {}).ok).toBe(false);
  });
});

