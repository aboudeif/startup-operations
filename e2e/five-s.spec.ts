import { expect, test } from "@playwright/test";
import { addActivity, goToTab, gotoApp } from "./helpers";

/**
 * M8 E2E scenarios 8-9 (plan Phase 8): creating 5S tasks (free-text
 * and from a planner activity) and moving them between sections with
 * the Move-to menu (the touch/keyboard path, not drag & drop).
 * M10-B scenarios 10-12: collapsed new-task options + edit/delete,
 * drag & drop between sections, and long-list internal scrolling.
 */

test("8. creates 5S tasks: free-text and from a planner activity", async ({ page }) => {
  await gotoApp(page);
  await addActivity(page, "Operations", "Fulfil order");
  await goToTab(page, "5S Management");

  await expect(page.getByRole("heading", { name: "Sort", exact: true })).toBeVisible();

  // Free-text task in Sort.
  await page.getByLabel("Add task to Sort", { exact: true }).first().fill("Clear the bench");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Clear the bench")).toBeVisible();

  // Task copied from a planner activity in Shine.
  await page.getByRole("combobox").filter({ hasText: "Choose a planner activity" }).nth(2).click();
  await page.getByRole("option", { name: "Fulfil order" }).click();
  await page.getByRole("button", { name: "Add planner activity as a task in Shine" }).click();
  await expect(page.getByText("Fulfil order").first()).toBeVisible();
  await expect(page.getByText(/From activity: Fulfil order/)).toBeVisible();

  await page.reload();
  await goToTab(page, "5S Management");
  await expect(page.getByText("Clear the bench")).toBeVisible();
});

test("9. moves a 5S task between sections with Move to", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "5S Management");

  await page.getByLabel("Add task to Sort", { exact: true }).first().fill("Label the shelves");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Label the shelves")).toBeVisible();

  const moveSelect = page.getByLabel('Move "Label the shelves" to another 5S section');
  await expect(moveSelect).toHaveValue("sort");
  await moveSelect.selectOption("sustain");
  await expect(page.getByLabel('Move "Label the shelves" to another 5S section')).toHaveValue(
    "sustain",
  );
  // Exactly one copy exists after the move (duplicate-proof, M5).
  await expect(page.getByText("Label the shelves")).toHaveCount(1);

  await page.reload();
  await goToTab(page, "5S Management");
  await expect(page.getByLabel('Move "Label the shelves" to another 5S section')).toHaveValue(
    "sustain",
  );
});

test("10. creates with collapsed new-task options, then edits and deletes a task", async ({
  page,
}) => {
  await gotoApp(page);
  await goToTab(page, "5S Management");

  // Owner/priority/due-date defaults live in a collapsed disclosure
  // per section (M10-B); opening it and setting values applies them
  // to the next created task, as the always-visible fields did.
  await page
    .locator("summary")
    .filter({ hasText: "Owner, priority & due date for new tasks" })
    .first()
    .click();
  await page.getByLabel("Priority for new Sort tasks").selectOption("high");
  await page.getByLabel("Due date for new Sort tasks").fill("2027-01-15");

  await page.getByLabel("Add task to Sort", { exact: true }).first().fill("Audit the bench");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Audit the bench")).toBeVisible();
  await expect(page.getByText("High priority", { exact: true })).toBeVisible();
  await expect(page.getByText("Due 2027-01-15", { exact: true })).toBeVisible();

  // Edit title + due date in place.
  await page.getByRole("button", { name: 'Edit "Audit the bench"' }).click();
  await page.getByLabel("Task title").fill("Audit the workbench");
  await page.getByLabel("Due date", { exact: true }).fill("2027-02-01");
  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.getByText("Audit the workbench")).toBeVisible();
  await expect(page.getByText("Due 2027-02-01", { exact: true })).toBeVisible();

  // Delete goes through the confirmation dialog.
  await page.getByRole("button", { name: 'Delete "Audit the workbench"' }).click();
  await page.getByRole("button", { name: "Delete task" }).click();
  await expect(page.getByText("Audit the workbench")).toHaveCount(0);
});

test("11. moves a 5S task between sections with drag & drop", async ({ page }) => {
  await gotoApp(page);
  await goToTab(page, "5S Management");

  await page.getByLabel("Add task to Sort", { exact: true }).first().fill("Drag me across");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Drag me across")).toBeVisible();

  // HTML5 drag & drop: dispatch the real drag events with a shared
  // DataTransfer, as a mouse drag would (Playwright's mouse drag does
  // not start native HTML5 drags). Events bubble to the card handlers.
  await page.evaluate(async () => {
    const title = [...document.querySelectorAll("p")].find(
      (element) => element.textContent === "Drag me across",
    );
    const targetHeading = [...document.querySelectorAll("h3")].find(
      (element) => element.textContent === "Sustain",
    );
    if (!title || !targetHeading) throw new Error("drag source/target not found");
    const dataTransfer = new DataTransfer();
    const fire = (element: Element, type: string) =>
      element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    fire(title, "dragstart");
    await frame();
    fire(targetHeading, "dragover");
    await frame();
    fire(targetHeading, "drop");
    await frame();
    fire(title, "dragend");
  });

  await expect(page.getByLabel('Move "Drag me across" to another 5S section')).toHaveValue(
    "sustain",
  );
  await expect(page.getByText("Drag me across")).toHaveCount(1);
});

test("12. a long task list scrolls inside its section instead of stretching the board", async ({
  page,
}) => {
  await gotoApp(page);
  await goToTab(page, "5S Management");

  const input = page.getByLabel("Add task to Sort", { exact: true }).first();
  for (let index = 1; index <= 12; index += 1) {
    await input.fill(`Long list task ${index}`);
    await page.keyboard.press("Enter");
    await expect(page.getByText(`Long list task ${index}`, { exact: true })).toBeVisible();
  }

  const list = page.getByRole("region", { name: "Sort tasks" });
  const metrics = await list.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  // Capped height with internal scrolling (FIVE_S_LAYOUT), so the
  // other columns are not stretched to this list's full height.
  expect(metrics.clientHeight).toBeLessThanOrEqual(512);
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
});
