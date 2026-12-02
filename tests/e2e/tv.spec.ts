import { expect, test } from "@playwright/test";

const SPOT_NAMES = ["1st Street Jetty", "Croatan Jetty", "Croatan Beach", "Sandbridge"];

test.describe("TV mode", () => {
  test.setTimeout(60_000);

  test("rotates through every spot with scores, provenance, and attribution", async ({ page }) => {
    const nonLocalRequests: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (!["localhost", "127.0.0.1"].includes(url.hostname) && url.protocol !== "data:") {
        nonLocalRequests.push(request.url());
      }
    });

    await page.clock.install();
    await page.goto("/tv");

    const score = page.getByRole("region", { name: "Swell Scope score" });
    await expect(score.getByText(/^\d+$/)).toBeVisible();
    await expect(page.getByLabel("Condition source freshness")).toContainText("Open-Meteo");
    // nested <footer> elements do not map to role=contentinfo; select by aria-label
    await expect(page.locator('footer[aria-label="Safety ticker and data attribution"]')).toContainText(
      "Forecast data: NOAA (NDBC, CO-OPS, NWS) and Open-Meteo (CC BY 4.0).",
    );

    const seen = new Set<string>();
    for (let segment = 0; segment < 12 && seen.size < SPOT_NAMES.length; segment += 1) {
      for (const spotName of SPOT_NAMES) {
        if (await page.getByRole("heading", { name: spotName, exact: true }).isVisible()) seen.add(spotName);
      }
      await page.clock.fastForward(13_000);
    }

    expect([...seen].sort()).toEqual([...SPOT_NAMES].sort());
    expect(nonLocalRequests).toEqual([]);
  });
});
