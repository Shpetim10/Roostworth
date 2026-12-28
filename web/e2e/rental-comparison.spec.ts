import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import type { Money } from "../lib/flat";

const example: components["schemas"]["PredictAnswer"] = JSON.parse(
  readFileSync(join(process.cwd(), "../api/examples/predict.json"), "utf8"),
);
const located = "/simulate?lat=41.327&lng=19.819";
const base: Money = { purchasePrice: 120000, yearlyCosts: 3200, ownerCosts: null, ownRent: 600 };

async function setup(page: Page, money: Partial<Money> = {}, response = example) {
  await page.addInitScript((value) => localStorage.setItem("roostworth-money", JSON.stringify(value)), {
    ...base,
    ...money,
  });
  const bodies: unknown[] = [];
  await page.route("**/api/predict", (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ json: response });
  });
  await page.goto(located);
  await expect(page.getByRole("heading", { name: "Airbnb or a tenant", exact: true })).toBeVisible();
  return bodies;
}
const comparison = (page: Page) => page.getByRole("region", { name: "Airbnb or a tenant", exact: true });
const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

async function form(page: Page, action: () => Promise<void>) {
  const mobile = (page.viewportSize()?.width ?? 1280) < 768;
  if (mobile) await page.getByRole("button", { name: /^2 bedrooms, 4 guests$/ }).click();
  await action();
  if (mobile) {
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
}

test("calibrated ranges, sources and comparison remain readable across themes and sizes", async ({
  page,
}, info) => {
  await setup(page);
  const section = comparison(page);
  await expect(section).toContainText("€5,673.15 / year");
  await expect(section).toContainText("€5,514.00 / year");
  await expect(section).toContainText("€3,855.00 to €7,595.00 / year");
  await expect(section).toContainText("Airbnb leaves €159.15 more per year");
  await expect(section).toContainText("Airbnb wins only above 51.07% of nights booked.");
  await expect(section).toContainText("You entered");
  await expect(section).toContainText("App calculated");
  await expect(section).toContainText("Example data");
  await expect(section).toContainText("made-up example income");
  await expect(section).toContainText("€300 / year in owner costs (default)");
  await expect(card(page, "Airbnb annual return")).toContainText("4.73%");
  await expect(card(page, "Airbnb annual return")).toContainText("3.21% to 6.33% per year");
  await expect(card(page, "Tenant annual return")).toContainText("4.60%");
  await expect(card(page, "Tenant annual return")).not.toContainText(" to ");
  await expect(card(page, "Airbnb payback")).toContainText("21.2");
  await expect(card(page, "Airbnb payback")).toContainText("15.8 to 31.1 years");
  await expect(card(page, "Tenant payback")).toContainText("21.8");
  await expect(
    page.getByRole("region", { name: "Prediction results", exact: true }).getByRole("region"),
  ).toHaveCount(4);
  await expect(page.locator("html")).toHaveClass(info.project.name.endsWith("dark") ? /dark/ : /light/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const roi = await card(page, "Airbnb annual return").boundingBox();
  const tenant = await card(page, "Tenant annual return").boundingBox();
  if (!roi || !tenant) throw new Error("Missing investment cards");
  if (info.project.name.startsWith("mobile")) expect(tenant.y).toBeGreaterThan(roi.y);
  else expect(tenant.y).toBe(roi.y);
  const dir = join(process.cwd(), "../docs/screenshots/task-43");
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${info.project.name}.png`), fullPage: true });
});

test("keyboard rent editing synchronizes both inputs, persists and keeps money out of requests and URL", async ({
  page,
}) => {
  const bodies = await setup(page);
  const input = comparison(page).getByRole("textbox", { name: "Monthly rent (€ / month)", exact: true });
  await input.focus();
  await expect(input).toBeFocused();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("750");
  await expect(comparison(page)).toContainText("A tenant leaves €1,294.35 more per year");
  await form(page, async () => {
    const own = page.getByRole("textbox", { name: "Own monthly rent (€ / month)", exact: true });
    await expect(own).toHaveValue("750");
    await own.fill("600");
    await page.getByRole("textbox", { name: "Purchase price (€)", exact: true }).fill("100000");
    await page.getByRole("textbox", { name: "Yearly costs (€ / year)", exact: true }).fill("3500");
  });
  await expect(input).toHaveValue("600");
  await expect(card(page, "Airbnb annual return")).toContainText("5.37%");
  await expect(comparison(page)).toContainText("A tenant leaves €140.85 more per year");
  await input.fill("-1");
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(comparison(page)).toContainText("Enter €0 or more");
  await input.fill("600");
  // Wait beyond the prediction debounce to catch accidental requests on private changes.
  await page.waitForTimeout(500);
  expect(bodies).toHaveLength(1);
  expect(Object.keys(bodies[0] as object).sort()).toEqual(["flat", "pin"]);
  expect(JSON.stringify(bodies)).not.toMatch(/purchasePrice|yearlyCosts|ownerCosts|ownRent/);
  expect(page.url()).not.toMatch(/purchasePrice|yearlyCosts|ownerCosts|ownRent/);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("roostworth-money") ?? "{}")),
  ).toMatchObject({ ownRent: 600, purchasePrice: 100000, yearlyCosts: 3500 });
});

test("exact tie, zero profit and a threshold at or above full occupancy are explicit", async ({ page }) => {
  // Test-only response mutation: exact zero avoids rounding a near tie into a tie.
  await setup(
    page,
    { yearlyCosts: 0, ownRent: 0, ownerCosts: 0 },
    {
      ...example,
      income: { low: 0, likely: 0, high: 0 },
    },
  );
  await expect(comparison(page)).toContainText("Both options leave the same yearly net profit.");
  await expect(card(page, "Airbnb annual return")).toContainText("0.00%");
  await expect(card(page, "Airbnb payback")).toContainText("No meaningful payback");
  await expect(card(page, "Tenant payback")).toContainText("No meaningful payback");
  await comparison(page).getByRole("textbox").fill("10000");
  await expect(comparison(page)).toContainText("Not even with every night booked.");
  await expect(comparison(page)).not.toContainText("1000%");
});

test("negative profits retain negative ROI and show losses without a negative payback", async ({ page }) => {
  await setup(page, { yearlyCosts: 15000, ownRent: 0 });
  await expect(comparison(page)).toContainText("-€6,126.85 / year");
  await expect(comparison(page)).toContainText("-€300.00 / year");
  await expect(comparison(page)).toContainText("Losses extend left");
  await expect(card(page, "Airbnb annual return")).toContainText("-5.11%");
  await expect(card(page, "Tenant annual return")).toContainText("-0.25%");
  for (const name of ["Airbnb payback", "Tenant payback"]) {
    await expect(card(page, name)).toContainText("No meaningful payback");
    await expect(card(page, name)).not.toContainText("NaN");
    await expect(card(page, name)).not.toContainText("Infinity");
  }
});

test("partially unprofitable income bounds preserve the finite payback endpoint", async ({ page }) => {
  await setup(page, { yearlyCosts: 8000 });
  await expect(card(page, "Airbnb payback")).toContainText("137.4");
  await expect(card(page, "Airbnb payback")).toContainText("Low: 42.9 years; high: no meaningful payback.");
  await expect(card(page, "Airbnb annual return")).toContainText("-0.79% to 2.33%");
});

test("missing and zero purchase prices prompt; missing inputs and zero nightly rate stay unavailable", async ({
  page,
}) => {
  await setup(
    page,
    { purchasePrice: null, yearlyCosts: null, ownRent: null },
    {
      ...example,
      rate: { low: 0, likely: 0, high: 0 },
    },
  );
  const investment = page.getByRole("region", { name: "Is it worth buying?", exact: true });
  await expect(investment).toContainText("Enter a purchase price greater than €0");
  await expect(comparison(page)).toContainText("Enter yearly costs and monthly rent");
  await expect(comparison(page)).toContainText("Break-even occupancy is unavailable");
  await form(page, async () => {
    await page.getByRole("textbox", { name: "Purchase price (€)", exact: true }).fill("0");
  });
  await expect(investment).toContainText("Enter a purchase price greater than €0");
  await form(page, async () => {
    await page.getByRole("textbox", { name: "Purchase price (€)", exact: true }).fill("120000");
  });
  await expect(card(page, "Airbnb payback")).toContainText("Enter the missing rental inputs");
  await expect(card(page, "Tenant annual return")).toContainText("Enter the missing rental inputs");
  await expect(investment.locator('[data-slot="skeleton"]')).toHaveCount(0);
});
