import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const example = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const located = "/simulate?lat=41.327&lng=19.819";
const shapes = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true }).locator('[data-slot="skeleton"]');

/** Holds the named answers back until the returned function is called. */
async function hold(page: Page, held: string[]) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  for (const name of ["predict", "season", "similar", "segment", "predict-grid"])
    await page.route(`**/api/${name}`, async (route) => {
      if (held.includes(name)) await gate;
      await route.fulfill({ json: example(name) });
    });
  return release;
}

const moving = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter(({ playState }) => playState === "running").length);

test("every slow part of the Simulator shows its shape until its answer arrives", async ({ page }) => {
  const release = await hold(page, ["season", "similar", "segment"]);
  await page.goto(located);
  const parts = ["Income over the year", "You compete in", "Similar flats"];
  for (const name of parts) await expect(shapes(page, name).first()).toBeVisible();
  expect(await moving(page)).toBeGreaterThan(0);
  release();
  for (const name of parts) await expect(shapes(page, name)).toHaveCount(0);
});

test("the results stay in place when the prediction arrives", async ({ page }) => {
  const release = await hold(page, ["predict"]);
  await page.goto(located);
  const results = page.getByRole("region", { name: "Prediction results", exact: true });
  await expect(results.getByRole("status")).toContainText("Loading prediction");
  const top = async () => (await results.boundingBox())!.y;
  const before = await top();
  release();
  await expect(page.getByRole("heading", { name: "Example prediction" })).toBeVisible();
  expect(Math.abs((await top()) - before)).toBeLessThan(60);
});

test("the map can be used while its predictions load", async ({ page }) => {
  const release = await hold(page, ["predict-grid"]);
  await page.goto("/map");
  const map = page.locator('section[aria-labelledby="income-map"]');
  await expect(map.getByRole("status")).toHaveText("Loading predictions…");
  await expect(map.locator('[data-slot="skeleton"]').first()).toBeVisible();
  await map.getByRole("button", { name: "Zoom in" }).click();
  release();
  await expect(map.locator('[data-slot="skeleton"]')).toHaveCount(0);
});

test("nothing moves for a user who prefers less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await hold(page, ["predict", "season", "similar", "segment"]);
  await page.goto(located);
  await expect(shapes(page, "Prediction results").first()).toBeVisible();
  expect(await moving(page)).toBe(0);
});

test("the loading text stays readable with forced colours", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await hold(page, ["predict", "season", "similar", "segment"]);
  await page.goto(located);
  const text = page.getByText("Loading prediction…", { exact: true });
  await expect(text).toBeVisible();
  const fill = await text.evaluate((element) => getComputedStyle(element).webkitTextFillColor);
  expect(fill).not.toBe("rgba(0, 0, 0, 0)");
});
