import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseOpenMeteoMarine, parseOpenMeteoWeather } from "@/lib/sources/open-meteo";

const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}`, "utf8")) as unknown;
describe("Open-Meteo parsers", () => {
  it("normalizes all marine locations", () => {
    const result = parseOpenMeteoMarine(fixture("open-meteo-marine.json"));
    expect(result.ok).toBe(true); if (!result.ok) return;
    expect(result.data).toHaveLength(4); expect(result.data[0].hourly.length).toBeGreaterThan(300);
    expect(result.data[0].hourly[0].time).toMatch(/Z$/); expect(result.data[0].hourly[0].swellPrimary).toHaveProperty("heightM");
  });
  it("normalizes weather wind from km/h to m/s", () => {
    const raw = fixture("open-meteo-weather.json") as Array<{ hourly: { wind_speed_10m: number[] } }>;
    const result = parseOpenMeteoWeather(raw); expect(result.ok).toBe(true); if (!result.ok) return;
    expect(result.data[0].hourly[0].windSpeedMs).toBeCloseTo(raw[0].hourly.wind_speed_10m[0] / 3.6);
    expect(result.data[0].sun.length).toBeGreaterThan(0);
  });
  it.each([parseOpenMeteoMarine, parseOpenMeteoWeather])("returns a typed error for corrupt input", (parse) => {
    const result = parse({ garbage: true }); expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toBeTruthy();
  });
});

