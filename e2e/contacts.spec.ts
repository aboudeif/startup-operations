import { expect, test } from "@playwright/test";
import { goToTab, gotoApp } from "./helpers";

/**
 * M15 E2E: contacts CRUD + classification, interaction history,
 * role holding, and the Network Map.
 */

test("creates a contact, records an interaction, sees the network map", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Contacts");
  await expect(page.getByRole("heading", { name: "Contacts & Relationships" })).toBeVisible();

  await page.getByRole("button", { name: "Add contact" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sara Supplier");
  await page.getByRole("dialog").getByLabel("Type", { exact: true }).selectOption("supplier");
  await page.getByLabel("Organization (name)").fill("Acme Ltd");
  await page.getByRole("checkbox", { name: "Founder" }).check();
  await page.getByRole("button", { name: "Save contact" }).click();

  await expect(page.getByText("Sara Supplier", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Supplier", { exact: true }).first()).toBeVisible();

  await page.getByLabel("Summary").fill("Agreed March pricing");
  await page.getByRole("button", { name: "Add interaction" }).click();
  await expect(page.getByText("Agreed March pricing")).toBeVisible();

  await page.getByRole("button", { name: "Network Map" }).click();
  await expect(page.getByRole("heading", { name: "Network Map" })).toBeVisible();
  await expect(page.getByText(/Sara Supplier — holds role — Founder/)).toBeVisible();

  await page.reload();
  await goToTab(page, "Contacts");
  await expect(page.getByText("Sara Supplier", { exact: true }).first()).toBeVisible();
});
