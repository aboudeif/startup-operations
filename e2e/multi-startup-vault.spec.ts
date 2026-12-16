import { expect, test } from "@playwright/test";
import { addActivity, goToTab, gotoApp } from "./helpers";

/**
 * M12 E2E: multi-startup isolation/switching and the encrypted
 * document vault (create, upload, lock, unlock, recovery code).
 */

test("startups are isolated and switching restores each workspace", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Alpha activity");

  // Create a second startup from the manager; it opens empty.
  await page.getByRole("button", { name: "Manage startups" }).click();
  await page.getByLabel("Startup name").fill("Beta Venture");
  await page.getByRole("button", { name: "Create and open" }).click();
  await expect(page.getByText('Startup "Beta Venture" created')).toBeVisible();
  await expect(page.getByText("Alpha activity")).toBeHidden();
  await addActivity(page, "Operations", "Beta activity");

  // Switch back via the header switcher: Alpha data intact, Beta absent.
  const switcher = page.getByLabel("Current startup");
  const options = await switcher.locator("option").allTextContents();
  expect(options).toContain("Beta Venture");
  await switcher.selectOption({ label: options.find((name) => name !== "Beta Venture") });
  await expect(page.getByText("Alpha activity")).toBeVisible();
  await expect(page.getByText("Beta activity")).toBeHidden();

  await page.reload();
  await expect(page.getByText("Alpha activity")).toBeVisible();
});

test("deleting a startup requires confirmation and removes only it", async ({ page }) => {
  await gotoApp(page);
  await page.getByRole("button", { name: "Manage startups" }).click();
  await page.getByLabel("Startup name").fill("Doomed Co");
  await page.getByRole("button", { name: "Create and open" }).click();
  await expect(page.getByText('Startup "Doomed Co" created')).toBeVisible();

  await page.getByRole("button", { name: "Manage startups" }).click();
  await page.getByRole("button", { name: "Delete Doomed Co" }).click();
  await expect(page.getByText(/permanently deleted/)).toBeVisible();
  await page.getByRole("button", { name: "Delete startup permanently" }).click();
  await expect(page.getByText('Startup "Doomed Co" deleted')).toBeVisible();
  const options = await page.getByLabel("Current startup").locator("option").allTextContents();
  expect(options).not.toContain("Doomed Co");
});

test("vault: create, upload, lock, wrong password, unlock, recovery code", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "Documents");
  await page.getByLabel("Master password", { exact: true }).fill("a strong master password");
  await page.getByLabel("Confirm master password").fill("a strong master password");
  await page.getByRole("button", { name: "Create encrypted vault" }).click();

  // Recovery code is shown once.
  await expect(page.getByRole("heading", { name: "Save your recovery code" })).toBeVisible();
  const recoveryCode = await page.getByLabel("Recovery code", { exact: true }).textContent();
  expect(recoveryCode).toBeTruthy();
  await page.getByRole("button", { name: "I saved my recovery code" }).click();

  // Upload a document; it lists under its category.
  await page.getByLabel("Category", { exact: true }).selectOption("contract");
  await page.locator('input[type="file"][multiple]').setInputFiles({
    name: "founder-agreement.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("confidential terms"),
  });
  await expect(page.getByText("founder-agreement.txt", { exact: true })).toBeVisible();

  // Lock: file names disappear.
  await page.getByRole("button", { name: "Lock vault" }).click();
  await expect(page.getByText("founder-agreement.txt", { exact: true })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Vault is locked" })).toBeVisible();

  // Wrong password does not unlock.
  await page.getByLabel("Master password", { exact: true }).fill("not the password");
  await page.getByRole("button", { name: "Unlock", exact: true }).click();
  await expect(page.getByText("That password did not unlock the vault.")).toBeVisible();

  // Recovery code unlocks.
  await page.getByRole("button", { name: "Use recovery code instead" }).click();
  await page.getByLabel("Recovery code", { exact: true }).fill(recoveryCode ?? "");
  await page.getByRole("button", { name: "Unlock", exact: true }).click();
  await expect(page.getByText("founder-agreement.txt", { exact: true })).toBeVisible();

  // Reload: vault exists and is locked again.
  await page.reload();
  await goToTab(page, "Documents");
  await expect(page.getByRole("heading", { name: "Vault is locked" })).toBeVisible();
  await expect(page.getByText("founder-agreement.txt", { exact: true })).toBeHidden();
});
