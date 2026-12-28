import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import type { Money } from "../lib/flat";

const example: components["schemas"]["PredictAnswer"] = JSON.parse(
  readFileSync(join(process.cwd(), "../api/examples/predict.json"), "utf8"),
);
const money: Money = { purchasePrice: 120000, yearlyCosts: 2500, ownerCosts: null, ownRent: 600 };
const located = "/simulate?lat=41.327&lng=19.819";
const card = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const controls = (page: Page) => card(page, "Stress test");

async function setup(page: Page, changes: Partial<Money> = {}, response = example) {
  await page.addInitScript((value) => localStorage.setItem("roostworth-money", JSON.stringify(value)), {
    ...money,
    ...changes,
  });
  const requests: unknown[] = [];
  await page.route("**/api/predict", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: response });
  });
  await page.goto(located);
  await expect(controls(page)).toBeVisible();
  return requests;
}

async function editMoney(page: Page, label: string, value: string) {
  const mobile = (page.viewportSize()?.width ?? 1280) < 768;
  if (mobile) await page.getByRole("button", { name: /^2 bedrooms, 4 guests$/ }).click();
  await page.getByRole("textbox", { name: label, exact: true }).fill(value);
  if (mobile) {
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
}

test("slider limits, 1% keyboard steps, touch targets and theme layout", async ({ page }, info) => {
  await setup(page);
  const specs = [
    { name: "Nights booked", min: -40, max: 0, end: "Home", step: "ArrowRight", expected: -39 },
    { name: "Nightly price", min: -30, max: 0, end: "Home", step: "ArrowRight", expected: -29 },
    { name: "Yearly costs", min: 0, max: 50, end: "End", step: "ArrowLeft", expected: 49 },
  ];
  for (const { name, min, max, end, step, expected } of specs) {
    const slider = controls(page).getByRole("slider", { name, exact: true });
    await expect(slider).toHaveAttribute("min", String(min));
    await expect(slider).toHaveAttribute("max", String(max));
    await expect(slider).toHaveAttribute("aria-valuenow", "0");
    await slider.focus();
    await expect(slider).toBeFocused();
    await page.keyboard.press(end);
    await expect(slider).toHaveAttribute("aria-valuenow", String(end === "Home" ? min : max));
    await page.keyboard.press(step);
    await expect(slider).toHaveAttribute("aria-valuenow", String(expected));
    await expect(slider).toHaveAttribute("aria-valuetext", /%/);
    const hitHeight = await slider.locator("..").evaluate((thumb) => {
      const after = getComputedStyle(thumb, "::after");
      return thumb.getBoundingClientRect().height - parseFloat(after.top) - parseFloat(after.bottom);
    });
    expect(hitHeight).toBeGreaterThanOrEqual(44);
    await controls(page).getByRole("button", { name: "Reset", exact: true }).click();
  }
  const nights = controls(page).getByRole("slider", { name: "Nights booked", exact: true });
  await nights.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(card(page, "Nights booked")).toContainText("51%");
  await expect(controls(page)).toContainText("Stress test is on");
  await expect(page.locator("html")).toHaveClass(info.project.name.endsWith("dark") ? /dark/ : /light/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("preset synchronizes the required example, comparison and investment; reset is exact and private", async ({
  page,
}, info) => {
  // Test-only mutation for the task's worked example, derived from the contract fixture.
  const requests = await setup(
    page,
    {},
    {
      ...example,
      rate: { low: 35, likely: 40, high: 45 },
      nights: { low: 0.5, likely: 0.6, high: 0.7 },
      income: { low: 7000, likely: 8760, high: 10000 },
    },
  );
  const names = ["Prediction results", "Airbnb or a tenant", "Is it worth buying?"];
  const before = await Promise.all(names.map((name) => card(page, name).innerText()));
  const saved = await page.evaluate(() => localStorage.getItem("roostworth-money"));
  const url = page.url();
  await controls(page).getByRole("button", { name: "Apply pessimistic preset" }).click();
  for (const [name, value] of [
    ["Nights booked", -20],
    ["Nightly price", -10],
    ["Yearly costs", 15],
  ] as const) {
    await expect(controls(page).getByRole("slider", { name, exact: true })).toHaveAttribute(
      "aria-valuenow",
      String(value),
    );
  }
  await expect(controls(page).getByRole("status")).toHaveText("Stress test is on");
  await expect(card(page, "Price per night")).toContainText("€36");
  await expect(card(page, "Nights booked")).toContainText("48%");
  await expect(card(page, "Yearly income")).toContainText("€6,307");
  await expect(card(page, "Yearly profit")).toContainText("Adjusted yearly costs: €2,875.00 / year");
  await expect(card(page, "Airbnb or a tenant")).toContainText("€2,486.12 / year");
  await expect(card(page, "Airbnb or a tenant")).toContainText("€5,514.00 / year");
  await expect(card(page, "Airbnb or a tenant")).toContainText("A tenant leaves €3,027.88 more per year");
  await expect(card(page, "Airbnb or a tenant")).toContainText("Airbnb wins only above 75.11%");
  await expect(card(page, "Airbnb annual return")).toContainText("2.07%");
  await expect(card(page, "Airbnb payback")).toContainText("48.3");
  for (const name of [
    "Price per night",
    "Nights booked",
    "Yearly income",
    "Yearly profit",
    "Airbnb annual return",
    "Airbnb payback",
  ]) {
    await expect(card(page, name)).toContainText("App calculated");
    await expect(card(page, name)).toContainText("Scenario bounds:");
  }
  await expect(card(page, "Prediction results")).toContainText("Example data");
  await expect(controls(page)).toContainText("not calibrated model prediction ranges");
  await expect(card(page, "Tenant annual return")).toContainText("4.60%");
  await expect(card(page, "Tenant payback")).toContainText("21.8");
  const dir = join(process.cwd(), "../docs/screenshots/task-45");
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${info.project.name}.png`), fullPage: true });
  await controls(page).getByRole("button", { name: "Reset", exact: true }).click();
  await expect(controls(page)).not.toContainText("Stress test is on");
  for (let i = 0; i < names.length; i++)
    await expect.poll(() => card(page, names[i]).innerText()).toBe(before[i]);
  await expect(card(page, "Yearly income")).toContainText("€7,000 to €10,000");
  expect(await page.evaluate(() => localStorage.getItem("roostworth-money"))).toBe(saved);
  expect(page.url()).toBe(url);
  await page.waitForTimeout(500);
  expect(requests).toHaveLength(1);
  expect(Object.keys(requests[0] as object).sort()).toEqual(["flat", "pin"]);
  expect(JSON.stringify(requests)).not.toMatch(/yearlyCosts|purchasePrice|ownerCosts|ownRent|stress|changes/);
});

test("missing costs do not imply zero costs, while rent and financial edits stay synchronized", async ({
  page,
}) => {
  const requests = await setup(page, { yearlyCosts: null, purchasePrice: null });
  await controls(page).getByRole("button", { name: "Apply pessimistic preset" }).click();
  await expect(card(page, "Yearly income")).toContainText("€7,516");
  await expect(card(page, "Yearly profit")).toContainText("Enter your yearly costs");
  await expect(card(page, "Is it worth buying?")).toContainText("Enter a purchase price greater than €0");
  await editMoney(page, "Yearly costs (€ / year)", "2500");
  await editMoney(page, "Purchase price (€)", "120000");
  await expect(card(page, "Yearly profit")).toContainText("Adjusted yearly costs: €2,875.00 / year");
  await card(page, "Airbnb or a tenant").getByRole("textbox").fill("750");
  await expect(card(page, "Airbnb or a tenant")).toContainText("€6,967.50 / year");
  await expect(card(page, "Tenant annual return")).toContainText("5.81%");
  await page.waitForTimeout(500);
  expect(requests).toHaveLength(1);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("roostworth-money") ?? "{}")),
  ).toMatchObject({ yearlyCosts: 2500, purchasePrice: 120000, ownRent: 750 });
});

test("pessimistic loss keeps negative ROI and has no meaningful payback", async ({ page }) => {
  await setup(page, { yearlyCosts: 15000 });
  await controls(page).getByRole("button", { name: "Apply pessimistic preset" }).click();
  await expect(card(page, "Airbnb or a tenant")).toContainText("-€10,861.33 / year");
  await expect(card(page, "Airbnb annual return")).toContainText("-9.05%");
  await expect(card(page, "Airbnb payback")).toContainText("No meaningful payback");
  await expect(card(page, "Airbnb payback")).not.toContainText("Infinity");
  await expect(card(page, "Airbnb payback")).not.toContainText("NaN");
  await expect(card(page, "Tenant annual return")).toContainText("4.60%");
});

test("a new flat starts without a stale scenario and a page reload does not persist adjustments", async ({
  page,
}) => {
  const requests = await setup(page);
  await controls(page).getByRole("button", { name: "Apply pessimistic preset" }).click();
  await editMoney(page, "Guests", "5");
  await expect(controls(page).getByRole("slider", { name: "Nights booked", exact: true })).toHaveAttribute(
    "aria-valuenow",
    "0",
  );
  await expect(card(page, "Yearly income")).toContainText("€8,300 to €12,700");
  await controls(page).getByRole("button", { name: "Apply pessimistic preset" }).click();
  await page.reload();
  await expect(controls(page).getByRole("slider", { name: "Nightly price", exact: true })).toHaveAttribute(
    "aria-valuenow",
    "0",
  );
  expect(requests).toHaveLength(3);
});
