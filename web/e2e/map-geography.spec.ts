import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const grid = JSON.parse(readFileSync(join(process.cwd(), "../api/examples/predict-grid.json"), "utf8"));
const zoomOf = async (page: Page) => Number(await page.getByLabel("Map zoom", { exact: true }).textContent());

async function ready(page: Page) {
  await page.route("**/api/predict-grid", (route) => route.fulfill({ json: grid }));
  await page.goto("/map");
  await expect(page.getByRole("button", { name: "Reset view", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Yearly income", exact: true })).toBeVisible();
  await expect(page.getByText("Loading predictions…", { exact: true })).toHaveCount(0);
}

test("real offline labels and new geographic detail at overview, street and building zoom", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  const outside: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route(
    (url) => url.protocol.startsWith("http") && url.origin !== "http://127.0.0.1:3100",
    (route) => {
      outside.push(route.request().url());
      return route.abort();
    },
  );
  const detailRequests: string[] = [];
  page.on("request", (request) => {
    if (/\/detail\/context.*\.geojson/.test(request.url())) detailRequests.push(request.url());
  });
  const labels = page.waitForResponse("**/map/detail/labels.geojson");
  const font = page.waitForResponse("**/map/Geist-Regular.woff2");
  await ready(page);
  expect((await (await labels).json()).features.length).toBeGreaterThan(0);
  const canvas = page.locator("canvas.maplibregl-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const folder = join(process.cwd(), "../docs/screenshots/map-geography");
  await mkdir(folder, { recursive: true });
  await page.waitForTimeout(800);
  await canvas.screenshot({ path: join(folder, `${info.project.name}-overview.png`) });
  expect(detailRequests).toHaveLength(0);
  const zoomIn = page.getByRole("button", { name: "Zoom in", exact: true });
  while ((await zoomOf(page)) < 15) await zoomIn.click();
  // A small screen can now start below the label layers' existing minzoom.
  // Assert the local font once labels are actually rendered, without raising the home zoom.
  expect((await font).ok()).toBe(true);
  await expect(page.locator('[data-geographic-detail="ready"]')).toBeVisible({ timeout: 20_000 });
  expect(detailRequests.length).toBeGreaterThan(0);
  await page.waitForTimeout(800);
  await canvas.screenshot({ path: join(folder, `${info.project.name}-streets.png`) });
  while ((await zoomOf(page)) < 18) await zoomIn.click();
  await expect(page.locator('[data-geographic-detail="ready"]')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);
  await canvas.screenshot({ path: join(folder, `${info.project.name}-buildings.png`) });
  while (await zoomIn.isEnabled()) await zoomIn.click();
  expect(await zoomOf(page)).toBe(19);
  await expect(page.locator('[data-geographic-detail="ready"]')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(500);
  await canvas.screenshot({ path: join(folder, `${info.project.name}-maximum.png`) });
  await page.getByRole("button", { name: "Reset view", exact: true }).click();
  expect(await zoomOf(page)).toBeLessThan(14);
  await canvas.click();
  const panel = page.getByRole((page.viewportSize()?.width ?? 1280) < 768 ? "dialog" : "complementary", {
    name: "Selected area",
    exact: true,
  });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("button", { name: "Test my flat here" })).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(folder, `${info.project.name}-selection.png`) });
  await panel.getByRole("button", { name: "Close area details" }).click();
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Ctrl+wheel zooms; dragging does not select a hexagon; zoom limits and reset still work", async ({
  page,
}, info) => {
  await ready(page);
  const canvas = page.locator("canvas.maplibregl-canvas");
  await canvas.scrollIntoViewIfNeeded();
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error("Map canvas missing");
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  const before = await zoomOf(page);
  const scroll = await page.evaluate(() => scrollY);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -80);
  await page.keyboard.up("Control");
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(before);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  while ((await zoomOf(page)) < 15) await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect(page.locator('[data-geographic-detail="ready"]')).toBeVisible({ timeout: 20_000 });
  if (info.project.use.hasTouch) {
    const session = await page.context().newCDPSession(page);
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    const beforePinch = await zoomOf(page);
    await session.send("Input.synthesizePinchGesture", {
      x,
      y,
      scaleFactor: 1.5,
      relativeSpeed: 800,
      gestureSourceType: "touch",
    });
    await expect.poll(() => zoomOf(page)).toBeGreaterThan(beforePinch);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++)
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + i * 4, y: y + i * 3 }],
      });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const beforePan = await zoomOf(page);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        { x: x - 35, y },
        { x: x + 35, y },
      ],
    });
    for (let i = 1; i <= 8; i++)
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          { x: x - 35 + i * 2, y: y + i * 2 },
          { x: x + 35 + i * 2, y: y + i * 2 },
        ],
      });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(350);
    expect(await zoomOf(page)).toBeCloseTo(beforePan, 1);
    await session.detach();
  }
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 65, bounds.y + bounds.height / 2 + 45, { steps: 15 });
  await page.mouse.up();
  await expect(page.locator('[data-geographic-detail="ready"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Test my flat here" })).toHaveCount(0);
  const zoomOut = page.getByRole("button", { name: "Zoom out", exact: true });
  for (let i = 0; i < 14 && (await zoomOut.isEnabled()); i++) await zoomOut.click();
  await expect(zoomOut).toBeDisabled();
  await page.getByRole("button", { name: "Reset view", exact: true }).click();
  await expect(page.getByRole("button", { name: "Zoom in", exact: true })).toBeEnabled();
});

test("failed local detail retains overview and can retry", async ({ page }) => {
  let available = false;
  await page.route("**/map/detail/context*.geojson", (route) =>
    available ? route.continue() : route.fulfill({ status: 503 }),
  );
  await ready(page);
  const zoomIn = page.getByRole("button", { name: "Zoom in", exact: true });
  while ((await zoomOf(page)) < 14) await zoomIn.click();
  await expect(
    page.getByText("Street detail unavailable. The overview map is still available."),
  ).toBeVisible();
  // Wait for the final camera's failed refresh before restoring the test service.
  // Otherwise its pending debounce can recover before Retry is actually clicked.
  const failure = page.waitForResponse(
    (response) => /\/map\/detail\/context.*\.geojson/.test(response.url()) && response.status() === 503,
  );
  await zoomIn.click();
  await failure;
  await expect(
    page.getByText("Street detail unavailable. The overview map is still available."),
  ).toBeVisible();
  available = true;
  await page.getByRole("button", { name: "Retry street detail" }).click();
  await expect(page.locator('[data-geographic-detail="ready"]')).toBeVisible({ timeout: 20_000 });
});
