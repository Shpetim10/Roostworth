import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { cellToLatLng } from "h3-js";

import type { Grid } from "../lib/prediction";
import { MONEY_KEY, NO_MONEY, queryToPlace, type Money } from "../lib/flat";
import { euro, range } from "../lib/format";
import { compactLegend, RENTAL_LEGEND } from "../lib/map-rental";
import { legend } from "../lib/map";

const example: Grid = JSON.parse(
  readFileSync(join(process.cwd(), "../api/examples/predict-grid.json"), "utf8"),
);
// Deliberately labelled examples, never used in the running application's data path.
const grid: Grid = {
  ...example,
  example: true,
  cells: example.cells.map((cell) => ({
    ...cell,
    income: { low: 8000, likely: 8760, high: 9500 },
    typical_rent: 600,
  })),
};
const initial: Money = {
  ...NO_MONEY,
  yearlyCosts: 2500,
  ownerCosts: 300,
  ownRent: 9999,
  purchasePrice: 123456,
};
const choice = (page: Page) => page.getByRole("button", { name: "Airbnb or long-term", exact: true });
const panel = (page: Page) =>
  page.getByRole((page.viewportSize()?.width ?? 1280) < 768 ? "dialog" : "complementary", {
    name: "Selected area",
    exact: true,
  });

async function setup(page: Page, data = grid, money = initial) {
  const requests: unknown[] = [];
  await page.addInitScript(
    ({ key, money }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(money));
    },
    {
      key: MONEY_KEY,
      money,
    },
  );
  await page.route("**/api/predict-grid", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: data });
  });
  await page.goto("/map");
  await expect(page.getByRole("button", { name: "Price per night", exact: true })).toBeVisible();
  return requests;
}

// Exercise the existing cross-tab shared-money subscription, including owner costs,
// which are edited in the Simulator rather than in the map's flat form.
async function changeMoney(page: Page, change: Partial<Money>) {
  await page.evaluate(
    ({ key, change }) => {
      const oldValue = localStorage.getItem(key);
      const newValue = JSON.stringify({ ...JSON.parse(oldValue ?? "{}"), ...change });
      localStorage.setItem(key, newValue);
      dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue, storageArea: localStorage }));
    },
    { key: MONEY_KEY, change },
  );
}

async function selectFirst(page: Page) {
  await page.getByRole("button", { name: "Show as list", exact: true }).click();
  await page.getByRole("button", { name: `Select area ${grid.cells[0].cell}`, exact: true }).click();
  await expect(panel(page)).toBeVisible();
  return panel(page).getByRole("region", { name: "Area rental comparison", exact: true });
}

test("seven exact theme colours, compact accessible legend and sourced net-profit details", async ({
  page,
}, info) => {
  await setup(page);
  await choice(page).focus();
  await page.keyboard.press("Enter");
  await expect(choice(page)).toHaveAttribute("aria-pressed", "true");
  const legend = page.getByRole("region", { name: "Map legend", exact: true });
  const entries = legend.getByRole("listitem");
  await expect(entries).toHaveCount(7);
  expect(await entries.allTextContents()).toEqual(RENTAL_LEGEND.map((entry) => entry.compact));
  expect(await entries.evaluateAll((items) => items.map((item) => item.getAttribute("aria-label")))).toEqual(
    RENTAL_LEGEND.map((entry) => entry.text),
  );
  await expect(legend).toContainText("Long-term wins");
  await expect(legend).toContainText("Middle: approximately equal");
  await expect(legend).toContainText("Airbnb wins");
  await expect(legend).toContainText("EUR per year");
  const palette = info.project.name.endsWith("dark")
    ? ["#BF5673", "#93495F", "#653A49", "#473840", "#6B5537", "#927040", "#B98A46"]
    : ["#93304C", "#B9717F", "#DDB9BE", "#ECE7E3", "#E4D2B4", "#CFAE7A", "#B98A46"];
  expect(
    await page.evaluate(() =>
      Array.from({ length: 7 }, (_, i) =>
        getComputedStyle(document.documentElement)
          .getPropertyValue(`--map-rental-${i + 1}`)
          .trim()
          .toUpperCase(),
      ),
    ),
  ).toEqual(palette);
  const layout = await legend.evaluate((node) => ({
    padding: parseFloat(getComputedStyle(node).padding),
    height: node.getBoundingClientRect().height,
  }));
  expect(layout.padding).toBeGreaterThanOrEqual(12);
  expect(layout.padding).toBeLessThanOrEqual(16);
  for (const bar of await legend.locator("li span[style]").all())
    expect((await bar.boundingBox())!.height).toBe(10);
  const folder = join(process.cwd(), "../docs/screenshots/task-59");
  await mkdir(folder, { recursive: true });
  await legend.screenshot({ path: join(folder, `${info.project.name}-legend.png`) });
  const details = await selectFirst(page);
  await expect(details).toContainText("Long-term rental has higher estimated net profit");
  await expect(details.getByRole("region", { name: "Airbnb annual net profit", exact: true })).toContainText(
    euro(4946),
  );
  await expect(details.getByRole("region", { name: "Airbnb annual net profit", exact: true })).toContainText(
    range(4300, 5575, euro),
  );
  await expect(
    details.getByRole("region", { name: "Long-term annual net profit", exact: true }),
  ).toContainText(euro(5514));
  await expect(details.getByRole("region", { name: "Annual net difference", exact: true })).toContainText(
    euro(-568),
  );
  await expect(details).toContainText("Reference estimate");
  await expect(details).toContainText("Model predicted");
  await expect(details).toContainText("You entered");
  await expect(panel(page)).toContainText("Example data");
  await expect(details).toContainText("income bounds include both strategies winning");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("private cost updates recalculate the active layer without a prediction request", async ({ page }) => {
  const requests = await setup(page);
  await choice(page).click();
  const details = await selectFirst(page);
  await changeMoney(page, { ownerCosts: 868 });
  await expect(details.getByText("Approximately equal", { exact: true })).toBeVisible();
  await changeMoney(page, { ownerCosts: 1000 });
  await expect(details).toContainText("Airbnb has higher estimated net profit");
  await expect(details.getByRole("region", { name: "Annual net difference", exact: true })).toContainText(
    "+" + euro(132),
  );
  await changeMoney(page, { ownRent: 1, purchasePrice: 999999 });
  await expect(details.getByRole("region", { name: "Annual net difference", exact: true })).toContainText(
    "+" + euro(132),
  );
  await changeMoney(page, { yearlyCosts: 3000 });
  await expect(details).toContainText("Long-term rental has higher estimated net profit");
  await expect(details.getByRole("region", { name: "Annual net difference", exact: true })).toContainText(
    euro(-368),
  );
  expect(requests).toHaveLength(1);
  expect(JSON.stringify(requests)).not.toMatch(/yearlyCosts|ownerCosts|ownRent|purchasePrice|123456|999999/);
  expect(page.url()).not.toMatch(/yearlyCosts|ownerCosts|ownRent|purchasePrice|123456|999999/);
});

test("missing reference hides the layer; partial missing data never becomes invented rent", async ({
  page,
}) => {
  await setup(page, { ...grid, cells: grid.cells.map((cell) => ({ ...cell, typical_rent: null })) });
  await expect(choice(page)).toHaveCount(0);
  await page.unroute("**/api/predict-grid");
  await page.route("**/api/predict-grid", (route) =>
    route.fulfill({
      json: {
        ...grid,
        cells: grid.cells.map((cell, i) => ({ ...cell, typical_rent: i === 0 ? null : 600 })),
      },
    }),
  );
  await page.reload();
  await choice(page).click();
  const details = await selectFirst(page);
  await expect(details).toContainText("Comparison unavailable");
  await expect(details).toContainText("No usable reference rent is available for this area");
  await expect(
    details.getByRole("region", { name: "Long-term annual net profit", exact: true }),
  ).not.toContainText(euro(5514));
});

test("missing costs are explicit, zero is valid and negative profits retain the smaller loss", async ({
  page,
}) => {
  await setup(page, grid, { ...initial, yearlyCosts: null, ownerCosts: null });
  await expect(choice(page)).toBeDisabled();
  await expect(page.getByText(/Enter yearly Airbnb costs in Your money/)).toBeVisible();
  // Use the actual form input as well as cross-tab owner-cost updates.
  const mobile = (page.viewportSize()?.width ?? 1280) < 768;
  if (mobile) await page.getByRole("button", { name: /bedroom.*guest/ }).click();
  await page.getByRole("textbox", { name: "Yearly costs (€ / year)", exact: true }).fill("0");
  if (mobile) await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(choice(page)).toBeEnabled();
  await choice(page).click();
  const details = await selectFirst(page);
  await expect(details).toContainText("Owner costs: €300 / year (project default)");
  await changeMoney(page, { yearlyCosts: 20000, ownerCosts: 15000 });
  await expect(details).toContainText("Both estimates are losses");
  await expect(details).toContainText("Long-term rental has higher estimated net profit");
  await expect(details.getByRole("region", { name: "Airbnb annual net profit", exact: true })).toContainText(
    euro(-12554),
  );
  await expect(
    details.getByRole("region", { name: "Long-term annual net profit", exact: true }),
  ).toContainText(euro(-9186));
});

test("comparison list sorts by keyboard and all original layers still work", async ({ page }) => {
  const varied = { ...grid, cells: grid.cells.map((cell, i) => ({ ...cell, typical_rent: 600 + i })) };
  await setup(page, varied);
  await choice(page).click();
  await page.getByRole("button", { name: "Show as list", exact: true }).click();
  const table = page.getByRole("table");
  const sort = table.getByRole("button", { name: "Annual net difference", exact: true });
  await sort.focus();
  await page.keyboard.press("Enter");
  await expect(table.getByRole("columnheader", { name: "Annual net difference" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await expect(table.locator("tbody tr").first()).toContainText(grid.cells.at(-1)!.cell);
  await page.keyboard.press("Enter");
  await expect(table.locator("tbody tr").first()).toContainText(grid.cells[0].cell);
  for (const [name, key] of [
    ["Yearly income", "income"],
    ["Price per night", "rate"],
    ["Nights booked", "nights"],
    ["Long-term rent", "rent"],
  ] as const) {
    await page
      .getByRole("group", { name: "Colour the map by", exact: true })
      .getByRole("button", { name, exact: true })
      .click();
    await expect(page.getByRole("list", { name: "Legend", exact: true }).getByRole("listitem")).toHaveText(
      legend(varied.cells, key).map(({ text }) => compactLegend(text)),
    );
    await expect(table.getByRole("columnheader", { name: "Annual net difference" })).toHaveCount(0);
    await expect(table.getByRole("columnheader", { name: "Area" })).toHaveAttribute("aria-sort", "ascending");
  }
  await choice(page).click();
  await expect(page.getByRole("list", { name: "Legend", exact: true }).getByRole("listitem")).toHaveCount(7);
});

test("test this comparison area opens the four Simulator results with the same private money", async ({
  page,
}) => {
  await setup(page);
  await page.route("**/api/predict", (route) =>
    route.fulfill({
      json: JSON.parse(readFileSync(join(process.cwd(), "../api/examples/predict.json"), "utf8")),
    }),
  );
  await page.route("**/api/similar", (route) =>
    route.fulfill({
      json: JSON.parse(readFileSync(join(process.cwd(), "../api/examples/similar.json"), "utf8")),
    }),
  );
  const original = queryToPlace(new URL(page.url()).search);
  await choice(page).click();
  await selectFirst(page);
  await panel(page).getByRole("button", { name: "Test my flat here", exact: true }).click();
  await expect(page).toHaveURL(/\/simulate\?/);
  const [lat, lng] = cellToLatLng(grid.cells[0].cell);
  expect(queryToPlace(new URL(page.url()).search)).toEqual({ ...original, pin: { lat, lng } });
  await expect(
    page.getByRole("region", { name: "Prediction results", exact: true }).getByRole("region"),
  ).toHaveCount(4);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), MONEY_KEY)).toEqual(initial);
  expect(page.url()).not.toMatch(/yearlyCosts|ownerCosts|ownRent|purchasePrice|123456|9999/);
});
