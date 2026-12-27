import { expect, type Locator, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";

const example: components["schemas"]["GridAnswer"] = JSON.parse(
  readFileSync(join(process.cwd(), "../api/examples/predict-grid.json"), "utf8"),
);
const live = { ...example, example: false, model_version: "test" };

const mapOf = (page: Page) => page.getByRole("region", { name: "Yearly income by area", exact: true });

/** Share of clearly wine-red pixels. The background has almost none, the hexagons cover much of the map. */
async function wineShare(page: Page, target: Locator) {
  const picture = (await target.screenshot()).toString("base64");
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data: pixels } = context.getImageData(0, 0, image.width, image.height);
    let wine = 0;
    for (let index = 0; index < pixels.length; index += 4)
      if (pixels[index] - pixels[index + 1] > 38) wine += 1;
    return wine / (pixels.length / 4);
  }, picture);
}

async function answer(page: Page, body: unknown) {
  const sent: unknown[] = [];
  await page.route("**/api/predict-grid", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: body });
  });
  return sent;
}

test("draws the hexagons without the internet, with credit and example badge", async ({ page }, testInfo) => {
  const outside: string[] = [];
  await page.route(
    (url) => url.protocol.startsWith("http") && url.origin !== "http://127.0.0.1:3100",
    (route) => {
      outside.push(route.request().url());
      return route.abort();
    },
  );
  // What the browser reports with the wifi off.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "onLine", { get: () => false });
    window.addEventListener("load", () => window.dispatchEvent(new Event("offline")));
  });
  const layers = ["roads", "water", "parks"].map((name) => page.waitForResponse(`**/map/${name}.geojson`));
  await answer(page, example);
  await page.goto("/map");

  const map = mapOf(page);
  await expect(map.getByText("Example data", { exact: true })).toBeVisible();
  await expect(map.getByText("Model predicted", { exact: true })).toBeVisible();
  await expect(map).toContainText("These colours and dots are made up.");
  await expect(map.getByText("Real listings", { exact: true })).toHaveCount(0);
  await expect(map.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();
  for (const layer of await Promise.all(layers)) expect(layer.ok()).toBe(true);
  await expect.poll(() => wineShare(page, map)).toBeGreaterThan(0.2);
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const dir = join(process.cwd(), "../docs/screenshots/task-28");
  await mkdir(dir, { recursive: true });
  await page.waitForTimeout(500); // the last road tiles
  await map.screenshot({ path: join(dir, `${testInfo.project.name}.png`) });
});

test("live answers carry no example badge and name the dots as real listings", async ({ page }) => {
  await answer(page, live);
  await page.goto("/map");
  const map = mapOf(page);
  await expect(map.getByText("Real listings", { exact: true })).toBeVisible();
  await expect(map.getByText("Example data", { exact: true })).toHaveCount(0);
  await expect(map).not.toContainText("made up");
});

test("shows loading, then a failure without hexagons, and tries again", async ({ page }) => {
  let working = false;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/predict-grid", async (route) => {
    if (working) return route.fulfill({ json: example });
    await held;
    await route.fulfill({ status: 503, json: { code: "service_unavailable", message: "", field: null } });
  });
  await page.goto("/map");
  const map = mapOf(page);
  await expect(map.getByRole("status")).toHaveText("Loading predictions…");
  release();
  await expect(map.getByRole("alert")).toContainText("Predictions unavailable");
  await expect(map.getByRole("status")).toHaveCount(0);
  expect(await wineShare(page, map)).toBeLessThan(0.02);

  working = true;
  await map.getByRole("button", { name: "Try again" }).click();
  await expect(map.getByRole("alert")).toHaveCount(0);
  await expect.poll(() => wineShare(page, map)).toBeGreaterThan(0.2);
});

test("a changed flat asks again, without money, and a known flat does not", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("roostworth-money", JSON.stringify({ purchasePrice: 123456, yearlyCosts: 3200 })),
  );
  const sent = await answer(page, example);
  await page.goto("/map");
  await expect.poll(() => sent.length).toBe(1);
  await expect(mapOf(page).getByRole("status")).toHaveCount(0);

  if ((page.viewportSize()?.width ?? 1280) < 768)
    await page.getByRole("button", { name: /^2 bedrooms, 4 guests$/ }).click();
  const guests = page.getByRole("textbox", { name: "Guests", exact: true });
  await guests.fill("7");
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toMatchObject({ flat: { guests: 7 } });
  await guests.fill("4");
  await expect(page).toHaveURL(/guests=4/);
  await page.waitForTimeout(600);
  expect(sent).toHaveLength(2);
  expect(sent.map((body) => Object.keys(body as object))).toEqual([["flat"], ["flat"]]);
  expect(JSON.stringify(sent)).not.toMatch(/123456|3200/);
});

test("a new theme repaints the same map, and the map is back after another screen", async ({ page }) => {
  const sent = await answer(page, example);
  await page.goto("/map");
  const map = mapOf(page);
  await expect.poll(() => wineShare(page, map)).toBeGreaterThan(0.2);
  const canvas = await map.locator("canvas").elementHandle();
  const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  const before = await map.locator("canvas").screenshot();

  await page.emulateMedia({ colorScheme: dark ? "light" : "dark" });
  await expect(page.locator("html")).toHaveClass(dark ? /light/ : /dark/);
  await expect.poll(async () => before.equals(await map.locator("canvas").screenshot())).toBe(false);
  await expect.poll(() => wineShare(page, map)).toBeGreaterThan(0.2);
  expect(await canvas!.evaluate((element) => element.isConnected)).toBe(true);

  const go = async (name: string) => {
    const link = page.getByRole("link", { name, exact: true });
    if (!(await link.isVisible())) await page.getByRole("button", { name: "Toggle Sidebar" }).click();
    await link.click();
  };
  await go("Simulator");
  await expect(page.getByRole("heading", { level: 1, name: "What would this flat earn?" })).toBeVisible();
  await go("Map");
  await expect(map).toBeVisible();
  await expect.poll(() => wineShare(page, map)).toBeGreaterThan(0.2);
  expect(sent).toHaveLength(1);
});

test("says so when the browser cannot draw a map", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await answer(page, example);
  await page.goto("/map");
  await expect(mapOf(page).getByRole("alert")).toContainText("This browser cannot draw the map");
});
