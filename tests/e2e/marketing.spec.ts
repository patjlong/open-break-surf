import { expect, test, type Page } from "@playwright/test";

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test.describe("public marketing pages", () => {
  test.setTimeout(60_000);

  test("home renders the hero and forecast CTA without console errors", async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your whole surf check");
    await expect(page).toHaveTitle(/Know before you go/);
    await expect(page.getByRole("link", { name: "Open the forecast" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("sources names every public forecast provider without console errors", async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto("/sources");
    for (const source of ["NOAA NDBC", "NOAA CO-OPS", "National Weather Service", "Open-Meteo"]) {
      await expect(page.getByText(source, { exact: false }).first()).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test("safety renders its guidance without console errors", async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto("/safety");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("A score is guidance, not permission.");
    await expect(page.getByText("When in doubt, don't paddle out.")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
