import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";

const read = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const prediction: components["schemas"]["PredictAnswer"] = read("predict");
const example: components["schemas"]["SimilarAnswer"] = read("similar");
const live = { ...example, example: false, model_version: "test" };
const located = "/simulate?lat=41.327&lng=19.819";

const section = (page: Page) => page.getByRole("region", { name: "Similar flats", exact: true });
const markers = (page: Page) => section(page).locator(".maplibregl-marker");

test.beforeEach(async ({ page }) => {
  await page.route("**/api/predict", (route) => route.fulfill({ json: prediction }));
});

async function answer(page: Page, body: unknown) {
  const sent: unknown[] = [];
  await page.route("**/api/similar", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: body });
  });
  return sent;
}

test("shows 15 real flats in a table and on a map, without the internet", async ({ page }) => {
  const outside: string[] = [];
  await page.route(
    (url) => url.protocol.startsWith("http") && url.origin !== "http://127.0.0.1:3100",
    (route) => {
      outside.push(route.request().url());
      return route.abort();
    },
  );
  await page.addInitScript(() =>
    localStorage.setItem(
      "roostworth-money",
      JSON.stringify({ purchasePrice: 123456, yearlyCosts: 3200, ownerCosts: 333, ownRent: 987 }),
    ),
  );
  const sent = await answer(page, live);
  await page.goto(located);

  const rows = section(page).getByRole("row");
  await expect(rows).toHaveCount(16); // with the header
  await expect(rows.nth(0)).toContainText("EUR per night");
  await expect(rows.nth(0)).toContainText("of the year");
  await expect(rows.nth(1)).toContainText("2 bedrooms, 4 guests");
  await expect(rows.nth(1)).toContainText("€44");
  await expect(rows.nth(1)).toContainText("56%");
  await expect(rows.nth(1)).toContainText("0.6 km");
  await expect(section(page).getByText("Real listings", { exact: true })).toHaveCount(1);
  await expect(section(page).getByText("Example data", { exact: true })).toHaveCount(0);

  await expect(section(page).getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();
  await expect(markers(page).filter({ hasText: "Your flat" })).toHaveCount(1);
  const numbers = (await markers(page).allTextContents()).filter((text) => text !== "Your flat");
  const shown = numbers.flatMap((text) => text.split(", ").map(Number)).sort((a, b) => a - b);
  expect(shown).toEqual(Array.from({ length: 15 }, (_, index) => index + 1));

  expect(sent).toHaveLength(1);
  expect(Object.keys(sent[0] as object).sort()).toEqual(["flat", "pin"]);
  expect(JSON.stringify(sent)).not.toMatch(/123456|purchasePrice|yearlyCosts|ownRent/);
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("made-up flats are called example data, and unknown details are named", async ({ page }, testInfo) => {
  await answer(page, example);
  await page.goto(located);
  await expect(section(page).getByText("Example data", { exact: true })).toBeVisible();
  await expect(section(page)).toContainText("They are not real listings.");
  await expect(section(page).getByText("Real listings", { exact: true })).toHaveCount(0);
  await expect(section(page).getByRole("table")).toContainText("Bedrooms not known");
  await expect(section(page).getByRole("table")).toContainText("guests not known");
  await expect(markers(page).filter({ hasText: "Your flat" })).toHaveCount(1);

  const dir = join(process.cwd(), "../docs/screenshots/task-44");
  await mkdir(dir, { recursive: true });
  await section(page).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500); // the last road tiles
  await section(page).screenshot({ path: join(dir, `${testInfo.project.name}.png`) });
});

test("without a pin nothing is asked and nothing is shown", async ({ page }) => {
  const sent = await answer(page, live);
  await page.goto("/simulate");
  await expect(page.getByRole("heading", { name: "Choose a location first" })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(section(page)).toHaveCount(0);
  expect(sent).toEqual([]);
});

test("missing listing data leaves the prediction in place and can be tried again", async ({ page }) => {
  let ready = false;
  await page.route("**/api/similar", (route) =>
    ready
      ? route.fulfill({ json: live })
      : route.fulfill({ status: 503, json: { code: "not_built", message: "internal detail", field: null } }),
  );
  await page.goto(located);
  await expect(section(page).getByRole("alert")).toContainText("Similar flats unavailable");
  await expect(section(page)).not.toContainText("internal detail");
  await expect(page.getByRole("region", { name: "Price per night", exact: true })).toContainText("€55");
  ready = true;
  await section(page).getByRole("button", { name: "Load similar flats again" }).click();
  await expect(section(page).getByRole("row")).toHaveCount(16);
  await expect(section(page).getByRole("alert")).toHaveCount(0);
});

test("a changed flat keeps the old list until the new one arrives, on the same map", async ({ page }) => {
  let finish: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let requests = 0;
  await page.route("**/api/similar", async (route) => {
    requests += 1;
    if (requests === 1) return route.fulfill({ json: live });
    await gate;
    return route.fulfill({ json: { ...live, flats: live.flats.toReversed() } });
  });
  await page.goto(located);
  await expect(markers(page).filter({ hasText: "Your flat" })).toHaveCount(1);
  const canvas = await section(page).locator("canvas").elementHandle();
  await page.evaluate(() => {
    const query = new URLSearchParams(window.location.search);
    query.set("guests", "5");
    window.history.pushState(null, "", `?${query}`);
  });
  await expect(section(page)).toContainText("Updating similar flats…");
  await expect(section(page).getByRole("row").nth(1)).toContainText("0.6 km");
  finish?.();
  await expect(section(page)).not.toContainText("Updating similar flats…");
  await expect(section(page).getByRole("row").nth(15)).toContainText("0.6 km");
  expect(await canvas?.evaluate((element) => element.isConnected)).toBe(true);
});
