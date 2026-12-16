import { expect, test, type Locator, type Page } from "@playwright/test";
import { addActivity, goToTab, gotoApp, openActivity, saveActivity } from "./helpers";

/**
 * Flow Map on the Reports page (its original page; Abdullah's
 * 2026-12-16 correction superseding M10 placement item A.9), under
 * the summary indicators, with M10 wheel zoom that never fights
 * page scroll, separate Reset View vs Fit to Screen, in-map
 * selected-node details, and empty-space deselection.
 */

async function setupFlow(page: Page): Promise<Locator> {
  await gotoApp(page);
  await addActivity(page, "Inbound Logistics", "Receive order");
  await addActivity(page, "Operations", "Fulfil order");
  await addActivity(page, "Service", "Support customer");
  await openActivity(page, "Receive order");
  await page.getByRole("button", { name: "Connects to Fulfil order (Operations)" }).click();
  await saveActivity(page);
  await goToTab(page, "Reports");
  const map = page.getByRole("region", { name: "Flow Map" });
  await expect(map).toBeVisible();
  await map.scrollIntoViewIfNeeded();
  return map;
}

/** A map node (not the same-named chip inside the details panel). */
function flowNode(map: Locator, name: string) {
  return map.getByRole("button", { name: new RegExp(`^${name}`) }).and(map.locator(".flow-node"));
}

async function viewportState(map: Locator) {
  const viewport = map.locator("[data-flow-viewport]");
  return {
    scale: Number(await viewport.getAttribute("data-scale")),
    x: Number(await viewport.getAttribute("data-x")),
    y: Number(await viewport.getAttribute("data-y")),
    graphWidth: Number(await viewport.getAttribute("data-graph-width")),
    graphHeight: Number(await viewport.getAttribute("data-graph-height")),
  };
}

test("sits at the top of Reports under the indicators, not in Planner", async ({ page }) => {
  const map = await setupFlow(page);
  const indicators = page.getByText("Activities", { exact: true }).first();
  const heading = page.getByRole("heading", { name: "Flow Map" });
  const health = page.getByRole("heading", { name: "Operational health" });
  const [indicatorsBox, headingBox, mapBox, healthBox] = await Promise.all([
    indicators.boundingBox(),
    heading.boundingBox(),
    map.boundingBox(),
    health.boundingBox(),
  ]);
  expect(indicatorsBox && headingBox && mapBox && healthBox).toBeTruthy();
  // Summary indicators, then the Flow Map, then the report cards.
  expect(headingBox!.y).toBeGreaterThan(indicatorsBox!.y);
  expect(healthBox!.y).toBeGreaterThan(mapBox!.y + mapBox!.height);

  await goToTab(page, "Planner");
  await expect(page.getByRole("heading", { name: "Flow Map" })).toBeHidden();
});

test("plain wheel scrolls the page; Ctrl + wheel zooms the map only", async ({ page }) => {
  const map = await setupFlow(page);
  await expect(page.getByText(/Ctrl\/⌘ \+ scroll to zoom/)).toBeVisible();
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);

  const scaleBefore = (await viewportState(map)).scale;
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollBefore);
  expect((await viewportState(map)).scale).toBe(scaleBefore);

  await map.scrollIntoViewIfNeeded();
  const boxAfter = (await map.boundingBox())!;
  await page.mouse.move(boxAfter.x + boxAfter.width / 2, boxAfter.y + boxAfter.height / 2);
  const scrollAtMap = await page.evaluate(() => window.scrollY);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -600);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await viewportState(map)).scale).toBeGreaterThan(scaleBefore);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrollAtMap)).toBeLessThanOrEqual(
    1,
  );
});

test("Reset View is the 100% default; Fit to Screen shows the whole graph", async ({ page }) => {
  const map = await setupFlow(page);
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  expect((await viewportState(map)).scale).toBeGreaterThan(1);

  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(page.getByRole("button", { name: "Reset view" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect((await viewportState(map)).scale).toBe(1);
  await expect(page.getByText("100%", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Fit to screen" }).click();
  await expect(page.getByRole("button", { name: "Fit to screen" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const fit = await viewportState(map);
  const box = (await map.boundingBox())!;
  expect(fit.scale).not.toBe(1);
  expect(fit.x).toBeGreaterThanOrEqual(0);
  expect(fit.y).toBeGreaterThanOrEqual(0);
  expect(fit.x + fit.graphWidth * fit.scale).toBeLessThanOrEqual(box.width + 1);
  expect(fit.y + fit.graphHeight * fit.scale).toBeLessThanOrEqual(box.height + 1);
});

test("selected details open inside the map; empty-space click deselects everything", async ({
  page,
}) => {
  const map = await setupFlow(page);
  const receive = flowNode(map, "Receive order");
  const fulfil = flowNode(map, "Fulfil order");
  const support = flowNode(map, "Support customer");

  await receive.click();
  const details = map.locator("[data-flow-details]");
  await expect(details).toBeVisible();
  await expect(details.getByText("Receive order")).toBeVisible();
  await expect(details.getByText(/Lane: Inbound Logistics/)).toBeVisible();
  await expect(details.getByRole("button", { name: "Fulfil order" })).toBeVisible();
  // The panel is inside the map, and unrelated nodes are dimmed.
  const [mapBox, detailsBox] = await Promise.all([map.boundingBox(), details.boundingBox()]);
  expect(detailsBox!.x).toBeGreaterThanOrEqual(mapBox!.x);
  expect(detailsBox!.y).toBeGreaterThanOrEqual(mapBox!.y);
  expect(detailsBox!.x + detailsBox!.width).toBeLessThanOrEqual(mapBox!.x + mapBox!.width + 1);
  expect(detailsBox!.y + detailsBox!.height).toBeLessThanOrEqual(mapBox!.y + mapBox!.height + 1);
  await expect(support).toHaveAttribute("opacity", "0.35");
  await expect(fulfil).toHaveAttribute("opacity", "1");

  // Panning from empty space must not deselect.
  await page.mouse.move(mapBox!.x + 24, mapBox!.y + mapBox!.height - 24);
  await page.mouse.down();
  await page.mouse.move(mapBox!.x + 104, mapBox!.y + mapBox!.height - 24, { steps: 8 });
  await page.mouse.up();
  await expect(details).toBeVisible();

  // Clicking empty space deselects: panel closes, every node normal.
  await map.click({ position: { x: 16, y: mapBox!.height - 16 } });
  await expect(details).toBeHidden();
  for (const node of [receive, fulfil, support]) {
    await expect(node).toHaveAttribute("opacity", "1");
    await expect(node).toHaveAttribute("aria-pressed", "false");
  }

  // Esc and the panel close button deselect too.
  await receive.click();
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
  await receive.click();
  await expect(details).toBeVisible();
  await details.getByRole("button", { name: "Close activity details" }).click();
  await expect(details).toBeHidden();
});

test("keyboard moves between related nodes", async ({ page }) => {
  const map = await setupFlow(page);
  const receive = flowNode(map, "Receive order");
  await receive.focus();
  await page.keyboard.press("Enter");
  await expect(map.locator("[data-flow-details]").getByText("Receive order")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(map.locator("[data-flow-details]").getByText("Fulfil order")).toBeVisible();
  await expect(flowNode(map, "Fulfil order")).toHaveAttribute("aria-pressed", "true");
});

test("fits the whole graph and keeps details inside the map on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const map = await setupFlow(page);
  await page.getByRole("button", { name: "Fit to screen" }).click();
  const fit = await viewportState(map);
  const box = (await map.boundingBox())!;
  expect(fit.x).toBeGreaterThanOrEqual(0);
  expect(fit.x + fit.graphWidth * fit.scale).toBeLessThanOrEqual(box.width + 1);
  await expect(page.getByRole("button", { name: "Reset view" })).toBeVisible();

  await flowNode(map, "Receive order").click();
  const details = map.locator("[data-flow-details]");
  await expect(details).toBeVisible();
  const detailsBox = (await details.boundingBox())!;
  expect(detailsBox.x).toBeGreaterThanOrEqual(box.x);
  expect(detailsBox.x + detailsBox.width).toBeLessThanOrEqual(box.x + box.width + 1);
  expect(detailsBox.y + detailsBox.height).toBeLessThanOrEqual(box.y + box.height + 1);
});
