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

/** Detect the quieter burgundy tint at 45% opacity; exclude the error UI above the canvas. */
async function wineShare(page: Page, area: Locator) {
  const picture = (
    await area.locator("canvas").screenshot({
      mask: [area.getByRole("alert"), area.getByRole("button", { name: "Try again", exact: true })],
      maskColor: "#000000",
    })
  ).toString("base64");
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
      if (pixels[index] > 65 && pixels[index] - pixels[index + 1] > 20) wine += 1;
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
  await expect.poll(() => wineShare(page, map), { timeout: 20_000 }).toBeGreaterThan(0.2);
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const dir = join(process.cwd(), "../docs/screenshots/task-29");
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
  await expect.poll(() => wineShare(page, map), { timeout: 20_000 }).toBeGreaterThan(0.2);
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
  await expect.poll(() => wineShare(page, map), { timeout: 15000 }).toBeGreaterThan(0.2);
  const canvas = await map.locator("canvas").elementHandle();
  const dark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
  const before = await map.locator("canvas").screenshot();

  await page.emulateMedia({ colorScheme: dark ? "light" : "dark" });
  await expect(page.locator("html")).toHaveClass(dark ? /light/ : /dark/);
  await expect.poll(async () => before.equals(await map.locator("canvas").screenshot())).toBe(false);
  await expect.poll(() => wineShare(page, map), { timeout: 20_000 }).toBeGreaterThan(0.2);
  expect(await canvas!.evaluate((element) => element.isConnected)).toBe(true);

  const go = async (name: string) => {
    const link = page.getByRole("link", { name, exact: true });
    if (!(await link.isVisible())) await page.getByRole("button", { name: "Toggle Sidebar" }).click();
    await link.click();
    // A closing mobile Sheet can still expose links during its exit animation.
    // Wait until it is gone before the next navigation decides whether to reopen it.
    if ((page.viewportSize()?.width ?? 1280) < 768)
      await expect(page.getByRole("dialog", { name: "Sidebar", exact: true })).toHaveCount(0);
  };
  await go("Simulator");
  await expect(page.getByRole("heading", { level: 1, name: "What would this flat earn?" })).toBeVisible();
  await go("Map");
  await expect(map).toBeVisible();
  await expect.poll(() => wineShare(page, map), { timeout: 20_000 }).toBeGreaterThan(0.2);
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

test("the layers recolour the same map and change legend and source", async ({ page }) => {
  const sent = await answer(page, live);
  await page.goto("/map");
  await expect.poll(() => wineShare(page, mapOf(page)), { timeout: 20_000 }).toBeGreaterThan(0.2);
  const area = page.locator("section", { has: page.getByRole("group", { name: "Colour the map by" }) });
  const canvas = area.locator("canvas");
  const first = await canvas.elementHandle();
  const legend = area.getByRole("list", { name: "Legend" });
  const hatched = area.getByText("Hatched: few real flats nearby, so the model is guessing more.");
  const learned = area.getByText(
    "Predicted from 123 real listings in Tirana and 68,183 in other cities. The dots show 257 real listings",
  );
  await expect(area.getByRole("button", { name: "Yearly income" })).toHaveAttribute("aria-pressed", "true");

  const pictures = [await canvas.screenshot()];
  for (const [name, unit, entry, source] of [
    ["Price per night", "EUR per night", /under €\d\d/, "Model predicted"],
    ["Nights booked", "of the year", /\d\d% or more/, "Model predicted"],
    ["Long-term rent", "EUR per month", /about €820/, "Reference estimate"],
    ["Yearly income", "EUR per year", /under €\d,\d00/, "Model predicted"],
  ] as const) {
    const button = area.getByRole("button", { name });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect(area.getByRole("button", { pressed: true })).toHaveCount(1);
    await expect(area.getByRole("heading", { name: `${name} by area` })).toBeVisible();
    await expect(area).toContainText(`${name}, ${unit}`);
    await expect(legend.getByRole("listitem")).toHaveCount(5);
    // Compact visible labels retain the exact original thresholds in accessible names.
    expect(
      await legend
        .getByRole("listitem")
        .evaluateAll((items) => items.map((item) => item.getAttribute("aria-label")).join(" ")),
    ).toMatch(entry);
    await expect(area.getByText(source, { exact: true })).toBeVisible();
    await expect(hatched).toHaveCount(name === "Long-term rent" ? 0 : 1);
    await expect(learned).toHaveCount(name === "Long-term rent" ? 0 : 1);
    await expect.poll(async () => pictures.at(-1)!.equals(await canvas.screenshot())).toBe(false);
    pictures.push(await canvas.screenshot());
    expect(await wineShare(page, area)).toBeGreaterThan(0.2);
  }
  // Pressing the active layer again keeps it.
  await area.getByRole("button", { name: "Yearly income" }).click();
  await expect(area.getByRole("button", { name: "Yearly income" })).toHaveAttribute("aria-pressed", "true");
  expect(await first!.evaluate((element) => element.isConnected)).toBe(true);
  expect(sent).toHaveLength(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("uncertain hexagons look different, and the rent hides without an estimate", async ({ page }) => {
  let cells = live.cells.map((cell) => ({ ...cell, uncertain: false }));
  await page.route("**/api/predict-grid", (route) => route.fulfill({ json: { ...live, cells } }));
  const plain = async () => {
    await page.goto("/map");
    const map = mapOf(page);
    await expect.poll(() => wineShare(page, map), { timeout: 20_000 }).toBeGreaterThan(0.2);
    await page.waitForTimeout(500); // the last road tiles
    return map;
  };
  const before = await plain();
  await expect(before.getByText(/^Hatched/)).toHaveCount(0);
  const picture = await before.locator("canvas").screenshot();
  await expect(before.getByRole("button", { name: "Long-term rent" })).toBeVisible();

  cells = live.cells.map((cell) => ({ ...cell, uncertain: true, typical_rent: null }));
  const after = await plain();
  await expect(after.getByText(/^Hatched/)).toBeVisible();
  expect(picture.equals(await after.locator("canvas").screenshot())).toBe(false);
  await expect(after.getByRole("button", { name: "Long-term rent" })).toHaveCount(0);
  await expect(after.getByRole("button", { name: "Nights booked" })).toBeVisible();
});
