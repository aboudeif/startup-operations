import { expect, type Page } from "@playwright/test";
import { APP_CONFIG, STORAGE_KEYS, STORAGE_SCHEMA } from "../src/config/app-config";

/**
 * Shared E2E helpers (M8). Selectors use accessible roles/labels —
 * the same names a user (or screen reader) sees — so the suite also
 * guards the M6 accessibility work. Storage keys/schema come from
 * app-config, never re-typed here (§6).
 */

export async function gotoApp(page: Page): Promise<void> {
  await page.goto("/");
  // M20: the Dashboard is the landing tab; most specs work in the
  // Planner, so go there explicitly (dashboard.spec.ts covers the
  // landing surface itself).
  await expect(page.getByRole("tab", { name: "Dashboard" })).toBeVisible();
  await page.getByRole("tab", { name: "Planner" }).click();
  await expect(page.getByRole("heading", { name: "Your Startup Operating System" })).toBeVisible();
}

export async function goToTab(
  page: Page,
  tab:
    | "Dashboard"
    | "Startup"
    | "Products"
    | "Planner"
    | "Roles"
    | "Tasks"
    | "Contacts"
    | "History"
    | "Roadmap"
    | "Calendar"
    | "Reports"
    | "5S Management"
    | "Documents"
    | "Setup",
): Promise<void> {
  // Nav is a Radix tablist; on mobile the 5S tab label shortens to "5S".
  const name = tab === "5S Management" ? /^5S( Management)?$/ : tab;
  await page.getByRole("tab", { name }).click();
}

/**
 * The activity's lane card. The same activity also appears as a
 * Flow Map node (role=button) and as flow-analysis chips named
 * exactly like it on the Reports page; the card is the one whose
 * accessible name continues with its owner line.
 */
export function activityCard(page: Page, name: string) {
  return page.getByRole("button", {
    name: new RegExp(`^${name} (Owner:|No owner assigned)`),
  });
}

/** Add an activity through the lane's inline add form. */
export async function addActivity(page: Page, lane: string, name: string): Promise<void> {
  await page.getByRole("button", { name: `Add activity to ${lane}` }).click();
  await page.getByPlaceholder("Activity name").fill(name);
  await page.keyboard.press("Enter");
  await expect(activityCard(page, name)).toBeVisible();
}

export async function openActivity(page: Page, name: string): Promise<void> {
  await activityCard(page, name).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Edit Activity" })).toBeVisible();
}

export async function saveActivity(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

/** Wrap a document in the current storage envelope, as the app writes it. */
export function envelope(data: unknown): string {
  return JSON.stringify({
    schemaVersion: STORAGE_SCHEMA.current,
    appVersion: APP_CONFIG.version,
    exportedAt: new Date().toISOString(),
    data,
  });
}

/**
 * Seed localStorage before the app loads (large-workspace and
 * corrupted-storage scenarios). Values are raw stored payloads.
 */
export async function seedStorage(page: Page, entries: Record<string, string>): Promise<void> {
  await page.addInitScript((seed: Record<string, string>) => {
    // Seed once per browser context: init scripts re-run on reload,
    // and re-seeding would undo whatever the test just did (e.g.
    // restoring a backup over corrupted storage).
    if (window.sessionStorage.getItem("e2e-seeded")) return;
    window.sessionStorage.setItem("e2e-seeded", "1");
    for (const [key, value] of Object.entries(seed)) {
      window.localStorage.setItem(key, value);
    }
  }, entries);
}

export { STORAGE_KEYS };
