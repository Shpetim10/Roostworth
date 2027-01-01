import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import { profitFromIncome } from "../lib/finance";
import { euro, range } from "../lib/format";

// Reuse the contract's official made-up example; no new prediction fixtures.
const example: components["schemas"]["PredictAnswer"] = JSON.parse(
  readFileSync(join(process.cwd(), "../api/examples/predict.json"), "utf8"),
);
const located = "/simulate?lat=41.327&lng=19.819";

async function seedMoney(page: Page, yearlyCosts: number | null = 3200) {
  await page.addInitScript((costs) => {
    localStorage.setItem(
      "roostworth-money",
      JSON.stringify({
        purchasePrice: 123456.78,
        yearlyCosts: costs,
        ownerCosts: 333.33,
        ownRent: 987.65,
      }),
    );
  }, yearlyCosts);
}

async function editForm(page: Page) {
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    await page.getByRole("button", { name: /^2 bedrooms, 4 guests$/ }).click();
  }
}

test("four results preserve API ranges, sources, private costs and theme layout", async ({
  page,
}, testInfo) => {
  await seedMoney(page);
  const bodies: unknown[] = [];
  await page.route("**/api/predict", async (route) => {
    bodies.push(route.request().postDataJSON());
    await route.fulfill({ json: example });
  });
  await page.goto(located);
  const results = page.getByRole("region", { name: "Prediction results", exact: true });
  await expect(page.getByRole("heading", { name: "Example prediction" })).toBeVisible();
  await expect(results.getByRole("region")).toHaveCount(4);
  const price = page.getByRole("region", { name: "Price per night", exact: true });
  await expect(price).toContainText("€55");
  await expect(price).toContainText("EUR per night");
  await expect(price).toContainText("€47 to €63");
  await expect(price).toContainText("Model predicted");
  const nights = page.getByRole("region", { name: "Nights booked", exact: true });
  await expect(nights).toContainText("52%");
  await expect(nights).toContainText("of the year");
  await expect(nights).toContainText("44% to 60%");
  const income = page.getByRole("region", { name: "Yearly income", exact: true });
  await expect(income).toContainText("€10,439");
  await expect(income).toContainText("EUR per year");
  await expect(income).toContainText("€8,300 to €12,700");
  await expect(income).toContainText("Cleaning fees are excluded.");
  await expect(income).toContainText(
    "Hosts who gave up are missing from this data, so averages look better than they are.",
  );
  const profit = page.getByRole("region", { name: "Yearly profit", exact: true });
  const expected = profitFromIncome(example.income, 3200);
  if (!expected || typeof expected === "number") throw new Error("Expected a profit range");
  await expect(profit).toContainText(euro(expected.likely));
  await expect(profit).toContainText(range(expected.low, expected.high, euro));
  await expect(profit).toContainText("App calculated");
  await expect(profit).toContainText("15% tax");
  await expect(results.getByText("Model predicted", { exact: true })).toHaveCount(3);
  await expect(results.getByText("Example data", { exact: true })).toBeVisible();
  await expect(results).toContainText("not a live prediction for your flat");
  expect(bodies).toHaveLength(1);
  expect(Object.keys(bodies[0] as object).sort()).toEqual(["flat", "pin"]);
  expect(JSON.stringify(bodies)).not.toMatch(
    /purchasePrice|yearlyCosts|ownerCosts|ownRent|123456|987\.65|333\.33/,
  );
  await expect(page.locator("html")).toHaveClass(testInfo.project.name.endsWith("dark") ? /dark/ : /light/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const cards = await results.getByRole("region").all();
  const first = await cards[0].boundingBox();
  const second = await cards[1].boundingBox();
  if (!first || !second) throw new Error("Missing card bounds");
  if (testInfo.project.name.startsWith("mobile")) expect(second.y).toBeGreaterThan(first.y);
  else expect(second.y).toBe(first.y);
  const dir = join(process.cwd(), "../docs/screenshots/task-34");
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${testInfo.project.name}.png`), fullPage: true });
});

test("missing pin links to the map with the flat and makes no prediction request", async ({ page }) => {
  let requests = 0;
  const buttonWarnings: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("native <button>")) buttonWarnings.push(message.text());
  });
  await page.route("**/api/predict", () => {
    requests += 1;
  });
  await page.goto("/simulate?guests=7");
  await expect(page.getByRole("heading", { name: "Choose a location first" })).toBeVisible();
  const link = page.getByRole("link", { name: "Choose on map", exact: true });
  await expect(link).toHaveAttribute("href", /\/map\?.*guests=7/);
  await expect(link).not.toHaveAttribute("type", "button");
  await link.focus();
  await expect(link).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/map\?.*guests=7/);
  await expect(
    page.getByRole("heading", { name: "Where would this flat earn most?", exact: true }),
  ).toBeVisible();
  expect(requests).toBe(0);
  expect(buttonWarnings).toEqual([]);
});

test("missing costs prompt for input, and explicit zero recalculates without another API request", async ({
  page,
}) => {
  await seedMoney(page, null);
  let requests = 0;
  await page.route("**/api/predict", async (route) => {
    requests += 1;
    await route.fulfill({ json: example });
  });
  await page.goto(located);
  const profit = page.getByRole("region", { name: "Yearly profit", exact: true });
  await expect(profit).toContainText("Enter your yearly costs");
  await expect(profit.locator('[data-slot="skeleton"]')).toHaveCount(0);
  await editForm(page);
  await page.getByRole("textbox", { name: "Yearly costs (€ / year)", exact: true }).fill("0");
  if ((page.viewportSize()?.width ?? 1280) < 768)
    await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(profit).toContainText("€8,873");
  expect(requests).toBe(1);
});

test("negative profit is displayed as a loss with its range", async ({ page }) => {
  await seedMoney(page, 15000);
  await page.route("**/api/predict", (route) => route.fulfill({ json: example }));
  await page.goto(located);
  const profit = page.getByRole("region", { name: "Yearly profit", exact: true });
  await expect(profit).toContainText("-€6,127");
  await expect(profit).toContainText("-€7,945 to -€4,205");
});

test("loading skeletons become an error with a keyboard retry, then a success", async ({ page }) => {
  let finish: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let requests = 0;
  await page.route("**/api/predict", async (route) => {
    requests += 1;
    if (requests === 1) {
      await gate;
      await route.fulfill({ status: 503, json: {} });
    } else await route.fulfill({ json: example });
  });
  await page.goto(located);
  const results = page.getByRole("region", { name: "Prediction results", exact: true });
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(results.getByRole("status")).toContainText("Loading prediction");
  // The number and its range, in each of the four cards.
  await expect(results.locator('[data-slot="skeleton"]')).toHaveCount(8);
  finish?.();
  await expect(
    page.getByRole("region", { name: "Prediction unavailable", exact: true }).getByRole("alert"),
  ).toContainText("Prediction unavailable");
  const retry = page.getByRole("button", { name: "Try again" });
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Example prediction" })).toBeVisible();
});

test("live responses show area uncertainty and above-average error warnings", async ({ page }) => {
  await page.route("**/api/predict", (route) =>
    route.fulfill({
      json: {
        ...example,
        example: false,
        area: { ...example.area, evidence: 2, uncertain: true, typical_error: 0.3 },
      },
    }),
  );
  await page.goto(located);
  await expect(page.getByRole("heading", { name: "Prediction for your flat" })).toBeVisible();
  await expect(page.getByText("Example data", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Prediction context")).toContainText("Few real listings are nearby");
  await expect(page.getByLabel("Prediction context")).toContainText("2 real listings within 1 km");
  await expect(page.getByLabel("Prediction context")).toContainText("30.0%");
  await expect(page.getByLabel("Prediction context")).toContainText("higher than the Tirana average");
});

test("changing the flat keeps the last values, marked as updating, until the new response arrives", async ({
  page,
}) => {
  let finish: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let requests = 0;
  await page.route("**/api/predict", async (route) => {
    requests += 1;
    if (requests > 1) await gate;
    await route.fulfill({
      json: requests > 1 ? { ...example, rate: { low: 50, likely: 60, high: 70 } } : example,
    });
  });
  await page.goto(located);
  await expect(page.getByRole("heading", { name: "Example prediction" })).toBeVisible();
  await editForm(page);
  await page.getByRole("textbox", { name: "Guests", exact: true }).fill("5");
  if ((page.viewportSize()?.width ?? 1280) < 768)
    await page.getByRole("button", { name: "Done", exact: true }).click();
  const results = page.getByRole("region", { name: "Prediction results", exact: true });
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(results.getByRole("status")).toContainText("Updating…");
  const price = page.getByRole("region", { name: "Price per night", exact: true });
  await expect(price).toContainText("€55");
  finish?.();
  await expect(price).toContainText("€60");
  await expect(price).not.toContainText("€55");
  await expect(results).toHaveAttribute("aria-busy", "false");
  await expect(results.getByRole("status")).not.toContainText("Updating…");
});
