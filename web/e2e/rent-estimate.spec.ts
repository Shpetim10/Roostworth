import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import { euro, percent, decimal } from "../lib/format";
import { paybackYears, rentProfit, returnOnInvestment } from "../lib/finance";
import type { Money } from "../lib/flat";

const fixture = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const prediction: components["schemas"]["PredictAnswer"] = fixture("predict");
const estimate: components["schemas"]["RentAnswer"] = fixture("rent-estimate");
const base: Money = { purchasePrice: 120000, yearlyCosts: 2500, ownerCosts: 400, ownRent: 600 };
const located = "/simulate?lat=41.327&lng=19.819";
const section = (page: Page) => page.getByRole("region", { name: "Estimate monthly rent", exact: true });
const comparison = (page: Page) => page.getByRole("region", { name: "Airbnb or a tenant", exact: true });
const monthly = (page: Page) =>
  comparison(page).getByRole("textbox", { name: "Monthly rent (€ / month)", exact: true });
const result = (page: Page) => page.getByRole("region", { name: "Rent estimate results", exact: true });
const getEstimate = (page: Page) =>
  section(page).getByRole("button", { name: "Get rent estimate", exact: true });

async function setup(page: Page, query = located, intercept = true) {
  // Seed once, so a reload tests the application's persistence, not the fixture's.
  await page.addInitScript((money) => {
    if (!localStorage.getItem("roostworth-money"))
      localStorage.setItem("roostworth-money", JSON.stringify(money));
  }, base);
  const predictRequests: unknown[] = [];
  const rentRequests: unknown[] = [];
  await page.route("**/api/predict", (route) => {
    predictRequests.push(route.request().postDataJSON());
    return route.fulfill({ json: prediction });
  });
  await page.route("**/api/similar", (route) => route.fulfill({ json: fixture("similar") }));
  await page.route("**/api/season", (route) => route.fulfill({ json: fixture("season") }));
  if (intercept)
    await page.route("**/api/rent-estimate", (route) => {
      rentRequests.push(route.request().postDataJSON());
      return route.fulfill({ json: estimate });
    });
  await page.goto(query);
  if (query.includes("lat=")) {
    await expect(page.getByRole("button", { name: "Estimate it for me", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Estimate it for me", exact: true }).click();
  }
  return { predictRequests, rentRequests };
}

test("real response values, source, steps and cluster bars are accessible in every theme and viewport", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const { rentRequests } = await setup(page);
  await expect(section(page).getByRole("checkbox")).toHaveCount(15);
  await expect(section(page)).toContainText("Apartment type: 2+1");
  await getEstimate(page).focus();
  await page.keyboard.press("Enter");
  await expect(result(page)).toContainText("€820.80");
  await expect(result(page)).toContainText("€656.64 to €984.96 / month");
  await expect(result(page)).toContainText("Selected rental cluster: B");
  await expect(result(page)).toContainText("Reference estimate");
  await expect(result(page)).toContainText("Example data");
  for (const step of estimate.steps) await expect(result(page)).toContainText(step.label);
  const clusters = result(page).getByRole("definition");
  for (const item of estimate.other_clusters) {
    await expect(result(page)).toContainText(`Cluster ${item.cluster}`);
    await expect(clusters.filter({ hasText: item.zones.join(", ") })).toHaveCount(1);
    await expect(result(page)).toContainText(`${euro(item.rent.likely, "en", 2)} / month`);
    await expect(result(page)).toContainText(
      `${euro(item.rent.low, "en", 2)} to ${euro(item.rent.high, "en", 2)} / month`,
    );
  }
  expect(rentRequests).toEqual([{ type: "2+1", m2: null, pin: { lat: 41.327, lng: 19.819 }, features: [] }]);
  await expect(monthly(page)).toHaveValue("600");
  await expect(comparison(page)).toContainText("Based on published asking rents, not signed contracts.");
  await expect(comparison(page)).toContainText("This estimate is not learned by our machine learning model.");
  await expect(page.locator("html")).toHaveClass(info.project.name.endsWith("dark") ? /dark/ : /light/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const button of [getEstimate(page), result(page).getByRole("button", { name: "Use this rent" })]) {
    expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("button", { name: "Estimate it for me", exact: true }).click();
  await expect(section(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Estimate it for me", exact: true }).click();
  await expect(result(page)).toBeVisible();
  const dir = join(process.cwd(), "../docs/screenshots/task-57");
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${info.project.name}.png`), fullPage: true });
  expect(errors).toEqual([]);
});

test("size limits and opposite features are enforced with keyboard controls and exact public request", async ({
  page,
}) => {
  const { rentRequests } = await setup(page);
  const size = section(page).getByRole("textbox", { name: "Apartment size (m², optional)" });
  for (const value of ["9", "501", "-10", "abc"]) {
    await size.fill(value);
    await expect(size).toHaveAttribute("aria-invalid", "true");
    await expect(getEstimate(page)).toBeDisabled();
  }
  expect(rentRequests).toHaveLength(0);
  for (const [first, second] of [
    ["Newly renovated", "Needs renovation"],
    ["Extra bathroom", "One bathroom fewer"],
    ["Under five years old", "Built before the 1990s"],
    ["No elevator, floor 3–4", "No elevator, floor 5 or higher"],
    ["Sunny most of the day", "Hardly any sunlight"],
  ]) {
    const a = section(page).getByRole("checkbox", { name: first, exact: true });
    const b = section(page).getByRole("checkbox", { name: second, exact: true });
    await a.focus();
    await page.keyboard.press("Space");
    await expect(a).toBeChecked();
    await b.focus();
    await page.keyboard.press("Space");
    await expect(b).toBeChecked();
    await expect(a).not.toBeChecked();
  }
  await size.fill("10");
  await getEstimate(page).click();
  await expect(result(page)).toBeVisible();
  expect(rentRequests[0]).toEqual({
    type: "2+1",
    m2: 10,
    pin: { lat: 41.327, lng: 19.819 },
    features: [
      "needs_work",
      "one_bathroom_fewer",
      "built_before_1990s",
      "no_elevator_floor_5_up",
      "hardly_any_sun",
    ],
  });
  await size.fill("500");
  await expect(result(page)).toHaveCount(0);
  await getEstimate(page).click();
  await expect(result(page)).toBeVisible();
  expect(rentRequests).toHaveLength(2);
});

test("explicit apply updates finances, keeps stress and private inputs, persists attribution, and manual rent wins", async ({
  page,
}) => {
  const { predictRequests, rentRequests } = await setup(page);
  const stress = page.getByRole("region", { name: "Stress test", exact: true });
  await stress.getByRole("button", { name: "Apply pessimistic preset" }).click();
  const airbnbBefore = await page.getByRole("region", { name: "Yearly profit", exact: true }).innerText();
  await getEstimate(page).click();
  await expect(result(page)).toBeVisible();
  await expect(monthly(page)).toHaveValue("600");
  await expect(result(page).getByRole("button", { name: "Use this rent" })).toBeDisabled();
  await monthly(page).fill(""); // Task 58: entered rent wins until explicitly cleared.
  await result(page).getByRole("button", { name: "Use this rent" }).click();
  await expect(monthly(page)).toHaveValue(String(estimate.rent.likely));
  await expect(comparison(page)).toContainText("Example reference rent applied");
  const profit = rentProfit(estimate.rent.likely, base.ownerCosts);
  if (profit === null) throw new Error("Missing expected tenant profit");
  await expect(comparison(page)).toContainText(`${euro(profit, "en", 2)} / year`);
  await expect(page.getByRole("region", { name: "Tenant annual return", exact: true })).toContainText(
    percent(returnOnInvestment(profit, base.purchasePrice)!, "en", 2),
  );
  await expect(page.getByRole("region", { name: "Tenant payback", exact: true })).toContainText(
    decimal(paybackYears(base.purchasePrice, profit)!),
  );
  await expect(stress.getByRole("slider", { name: "Nights booked", exact: true })).toHaveAttribute(
    "aria-valuenow",
    "-20",
  );
  expect(await page.getByRole("region", { name: "Yearly profit", exact: true }).innerText()).toBe(
    airbnbBefore,
  );
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("roostworth-money") ?? "{}"))).toEqual({
    ...base,
    ownRent: estimate.rent.likely,
  });
  expect(predictRequests).toHaveLength(1);
  expect(rentRequests).toHaveLength(1);
  expect(JSON.stringify([...predictRequests, ...rentRequests])).not.toMatch(
    /ownRent|purchasePrice|ownerCosts|yearlyCosts/,
  );
  expect(page.url()).not.toMatch(/ownRent|purchasePrice|ownerCosts|yearlyCosts/);
  await page.reload();
  await expect(monthly(page)).toHaveValue(String(estimate.rent.likely));
  await expect(comparison(page)).toContainText("Example reference rent applied");
  await monthly(page).fill("700");
  await expect(comparison(page)).not.toContainText("reference rent applied");
  await expect(comparison(page)).toContainText("Tenant results use your entered rent");
  expect(await page.evaluate(() => localStorage.getItem("roostworth-rent-source"))).toBeNull();
});

test("all supported bedroom types derive from shared state; four or more and missing location cannot request", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const { rentRequests } = await setup(page);
  for (const [bedrooms, type] of [
    [0, "Studio"],
    [1, "1+1"],
    [2, "2+1"],
    [3, "3+1"],
    [4, null],
    [6, null],
  ] as const) {
    await page.goto(`${located}&bedrooms=${bedrooms}`);
    await page.getByRole("button", { name: "Estimate it for me", exact: true }).click();
    if (type) {
      await expect(section(page)).toContainText(`Apartment type: ${type}`);
      await getEstimate(page).click();
      await expect(result(page)).toBeVisible();
      expect((rentRequests.at(-1) as { type: string }).type).toBe(type === "Studio" ? "studio" : type);
    } else {
      await expect(section(page).getByRole("alert")).toContainText("No reference estimate is available");
      await expect(getEstimate(page)).toBeDisabled();
      await monthly(page).fill("750");
      await expect(monthly(page)).toHaveValue("750");
    }
  }
  expect(rentRequests).toHaveLength(4);
  await page.goto("/simulate");
  await expect(page.getByRole("heading", { name: "Choose a location first" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Estimate it for me", exact: true })).toHaveCount(0);
  expect(rentRequests).toHaveLength(4);
});

test("service errors, unsupported responses and malformed ranges are safe and retryable", async ({
  page,
}) => {
  await setup(page, located, false);
  let response: unknown = { code: "service_unavailable", message: "internal secret" };
  let status = 503;
  await page.route("**/api/rent-estimate", (route) => route.fulfill({ status, json: response }));
  await getEstimate(page).click();
  await expect(section(page).getByRole("alert")).toHaveText(
    "The rent estimate is unavailable. Please try again.",
  );
  response = { code: "no_estimate" };
  status = 422;
  await getEstimate(page).click();
  await expect(section(page).getByRole("alert")).toContainText("No reference estimate is available");
  response = { ...estimate, rent: { low: 900, likely: 800, high: 1000 } };
  status = 200;
  await getEstimate(page).click();
  await expect(section(page).getByRole("alert")).toContainText("unavailable");
  await expect(result(page)).toHaveCount(0);
  response = { ...estimate, example: false };
  await getEstimate(page).click();
  await expect(result(page)).toBeVisible();
  await expect(result(page)).not.toContainText("Example data");
  await expect(section(page).getByRole("alert")).toHaveCount(0);
  await expect(monthly(page)).toHaveValue("600");
});

test("changed inputs abort pending requests and obsolete results can never be applied", async ({ page }) => {
  await setup(page, located, false);
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route("**/api/rent-estimate", async (route) => {
    calls++;
    if (calls === 1) await gate;
    await route.fulfill({ json: estimate }).catch(() => {});
  });
  await getEstimate(page).click();
  await expect(section(page).getByRole("status")).toContainText("Looking up");
  await expect(section(page).getByRole("button", { name: "Estimating rent…" })).toBeDisabled();
  const size = section(page).getByRole("textbox", { name: "Apartment size (m², optional)" });
  await size.fill("80");
  await expect(getEstimate(page)).toBeEnabled();
  release!();
  await expect(result(page)).toHaveCount(0);
  await size.fill(""); // Returning to the previous request must not resurrect its cancelled loading state.
  await expect(getEstimate(page)).toBeEnabled();
  await getEstimate(page).click();
  await expect(result(page)).toBeVisible();
  await size.fill("9");
  await expect(result(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Use this rent" })).toHaveCount(0);
  await expect(monthly(page)).toHaveValue("600");
});
