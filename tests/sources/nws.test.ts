import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractRipCurrentRisks, parseNwsAlerts, parseNwsSurfZone } from "@/lib/sources/nws";
const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}`, "utf8")) as unknown;
describe("NWS parsers", () => {
  it("normalizes alerts including onset and ends", () => {
    const result = parseNwsAlerts([fixture("nws-alerts-vaz098.json"), fixture("nws-alerts-anz656.json")]);
    expect(result.ok).toBe(true); if (!result.ok) return;
    expect(result.data).toHaveLength(1); expect(result.data[0].onset).toMatch(/Z$/); expect(result.data[0].ends).toMatch(/Z$/);
    expect(result.data[0].zones).toContain("https://api.weather.gov/zones/forecast/ANZ656");
  });
  it("extracts LOW, MODERATE, and HIGH risk lines per beach section", () => {
    const fixtureValue = fixture("nws-srf-akq-latest.json") as { productText: string };
    const risks = extractRipCurrentRisks(fixtureValue.productText);
    const virginiaBeach = risks.find((item) => item.beaches.includes("Virginia Beach"));
    expect(virginiaBeach?.periods.map((item) => item.risk)).toEqual(["moderate", "high"]);
    const synthetic = fixtureValue.productText.replaceAll("Moderate.", "Low.");
    expect(extractRipCurrentRisks(synthetic).some((section) => section.periods.some((item) => item.risk === "low"))).toBe(true);
    const parsed = parseNwsSurfZone(fixtureValue, "Sandbridge"); expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.ripCurrentRisk).toBe("moderate");
  });
  it("returns typed errors for corrupted payloads", () => {
    expect(parseNwsAlerts({ features: "bad" }).ok).toBe(false); expect(parseNwsSurfZone({ productText: "short" }).ok).toBe(false);
  });
});

