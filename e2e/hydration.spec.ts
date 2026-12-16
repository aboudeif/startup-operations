import { expect, test, type Page } from "@playwright/test";
import { STORAGE_KEYS, gotoApp, seedStorage } from "./helpers";

/**
 * B-26 regression: React hydration mismatch #418 on every load.
 *
 * The masked TanStack Start SPA shell contained only the root match,
 * so the client rendered the planner during hydration against an
 * empty shell and React logged #418 as a page error (earlier rounds
 * checked console errors only and missed it). The single route is now
 * prerendered in full; these tests capture page errors AND console
 * errors on load — empty storage and corrupted storage — and require
 * none, with the app fully rendered.
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}

test("loads without hydration errors (empty storage)", async ({ page }) => {
  const errors = collectErrors(page);
  await gotoApp(page);
  await expect(page.getByRole("tab", { name: "Planner" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("loads without hydration errors (corrupted storage recovery)", async ({ page }) => {
  const errors = collectErrors(page);
  await seedStorage(page, { [STORAGE_KEYS.planner]: "{damaged" });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Your planner data could not be loaded" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("loads without hydration errors (legacy v1 storage)", async ({ page }) => {
  const errors = collectErrors(page);
  const legacy = JSON.stringify({
    types: [{ id: "t1", name: "Operations", color: "#10b981" }],
    roles: [{ id: "r1", name: "Founder", summary: "" }],
    pillars: [],
    activities: [],
  });
  await seedStorage(page, { [STORAGE_KEYS.legacyPlanner[0]]: legacy });
  await gotoApp(page);
  expect(errors).toEqual([]);
});
