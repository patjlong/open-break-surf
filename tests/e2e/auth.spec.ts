import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { expect, test, type APIRequestContext } from "@playwright/test";

interface LocalSupabaseConfig {
  serviceRoleKey: string;
  url: string;
}

function localSupabaseConfig(): LocalSupabaseConfig {
  const fileValues = Object.fromEntries(
    readFileSync(".env.local", "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.trimStart().startsWith("#") && line.includes("="))
      .map((line) => {
        const separator = line.indexOf("=");
        return [line.slice(0, separator).trim(), line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "")];
      }),
  );
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? fileValues.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? fileValues.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) throw new Error("Local Supabase URL and service role key are required for auth e2e tests.");
  const parsedUrl = new URL(url);
  if (parsedUrl.protocol !== "http:" || parsedUrl.hostname !== "127.0.0.1" || parsedUrl.port !== "54321") {
    throw new Error("Auth e2e tests only permit Supabase at http://127.0.0.1:54321.");
  }
  return { url: parsedUrl.origin, serviceRoleKey };
}

async function createLocalUser(request: APIRequestContext, email: string, password: string): Promise<string> {
  const config = localSupabaseConfig();
  const response = await request.post(`${config.url}/auth/v1/admin/users`, {
    headers: { apikey: config.serviceRoleKey, Authorization: `Bearer ${config.serviceRoleKey}` },
    data: { email, password, email_confirm: true },
  });
  expect(response.ok(), await response.text()).toBe(true);
  const body = (await response.json()) as { id?: unknown };
  if (typeof body.id !== "string") throw new Error("Local Supabase did not return the created user id.");
  return body.id;
}

async function deleteLocalUser(request: APIRequestContext, userId: string): Promise<void> {
  const config = localSupabaseConfig();
  const response = await request.delete(`${config.url}/auth/v1/admin/users/${userId}`, {
    headers: { apikey: config.serviceRoleKey, Authorization: `Bearer ${config.serviceRoleKey}` },
  });
  expect(response.ok(), await response.text()).toBe(true);
}

test.describe("authentication and private app paths", () => {
  test.setTimeout(60_000);

  test("redirects an unauthenticated visitor from the app to login", async ({ page }) => {
    await page.goto("/app");
    await expect(page).toHaveURL(/\/login\?next=%2Fapp$/);
    await expect(page.getByRole("heading", { name: "Your surf day, with the source left on." })).toBeVisible();
  });

  test("logs in a local user and saves a board to the quiver", async ({ page, request }, testInfo) => {
    const email = `playwright-${testInfo.project.name}-${randomUUID()}@example.com`;
    const password = `Pw-${randomUUID()}!`;
    const boardLabel = `E2E board ${randomUUID().slice(0, 8)}`;
    let userId: string | undefined;

    try {
      userId = await createLocalUser(request, email, password);
      await page.goto("/login");
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.locator('button[type="submit"]').filter({ hasText: "Sign in" }).click();

      await expect(page).toHaveURL(/\/app$/);
      await expect(page.getByRole("heading", { name: "Know before you go." })).toBeVisible();
      await expect(page.getByRole("link", { name: /^Open .+ forecast$/ })).toHaveCount(4);

      await page.goto("/app/quiver");
      const boards = page.getByRole("region", { name: "Boards" });
      await boards.getByRole("button", { name: "Add" }).click();
      const dialog = page.getByRole("dialog", { name: "Add board" });
      await expect(dialog).toBeVisible();
      await dialog.getByLabel("Label").fill(boardLabel);
      await dialog.getByLabel("Length").fill("6'2\"");
      await dialog.getByLabel("Volume (L)").fill("32.5");
      await dialog.getByRole("button", { name: "Save gear" }).click();

      await expect(page.getByText("Gear added.")).toBeVisible();
      // gear labels render in CardTitle (a div), not a heading role
      await expect(boards.getByText(boardLabel, { exact: true })).toBeVisible();
    } finally {
      if (userId) await deleteLocalUser(request, userId);
    }
  });
});
