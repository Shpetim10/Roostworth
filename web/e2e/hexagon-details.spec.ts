import { expect, type Page, test } from "@playwright/test";
import { cellToLatLng } from "h3-js";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import { MONEY_KEY, placeToQuery, queryToPlace } from "../lib/flat";
import { count, euro, percent, range } from "../lib/format";

const grid: components["schemas"]["GridAnswer"] = JSON.parse(
  readFileSync(join(process.cwd(), "../api/examples/predict-grid.json"), "utf8"),
);
const prediction: components["schemas"]["PredictAnswer"] = JSON.parse(
  readFileSync(join(process.cwd(), "../api/examples/predict.json"), "utf8"),
);
const panel = (page: Page) =>
  page.getByRole((page.viewportSize()?.width ?? 1280) < 768 ? "dialog" : "complementary", {
    name: "Selected area",
    exact: true,
  });
const select = (page: Page, cell: string) =>
  page.getByRole("button", { name: `Select area ${cell}`, exact: true });

async function setup(page: Page, example = true) {
  await page.route("**/api/predict-grid", (route) => route.fulfill({ json: { ...grid, example } }));
  await page.goto("/map");
  await expect(page.getByRole("button", { name: "Price per night", exact: true })).toBeVisible();
}

test("click a hexagon, inspect its values, close and reopen in both themes", async ({ page }, info) => {
  await setup(page);
  const canvas = page.locator("canvas.maplibregl-canvas");
  await expect(canvas).toBeVisible();
  // Wait for the worker's actual paint, not an arbitrary delay on a busy laptop.
  await expect
    .poll(
      async () => {
        const picture = (await canvas.screenshot()).toString("base64");
        return page.evaluate(async (picture) => {
          const image = new Image();
          image.src = `data:image/png;base64,${picture}`;
          await image.decode();
          const drawing = new OffscreenCanvas(image.width, image.height);
          const context = drawing.getContext("2d")!;
          context.drawImage(image, 0, 0);
          const { data } = context.getImageData(0, 0, image.width, image.height);
          let coloured = 0;
          for (let index = 0; index < data.length; index += 4)
            if (data[index] > 65 && data[index] - data[index + 1] > 20) coloured += 1;
          return coloured / (data.length / 4);
        }, picture);
      },
      { timeout: 15000 },
    )
    .toBeGreaterThan(0.2);
  await canvas.click();
  const details = panel(page);
  await expect(details).toBeVisible();
  const text = await details.innerText();
  const cell = grid.cells.find((entry) => text.includes(entry.cell));
  expect(cell).toBeDefined();
  if (!cell) throw new Error("Selected cell is not in the grid");
  await expect(details.getByRole("region", { name: "Price per night", exact: true })).toContainText(
    range(cell.rate.low, cell.rate.high, euro),
  );
  await expect(details.getByRole("region", { name: "Price per night", exact: true })).toContainText(
    euro(cell.rate.likely),
  );
  await expect(details.getByRole("region", { name: "Nights booked" })).toContainText(
    range(cell.nights.low, cell.nights.high, percent),
  );
  await expect(details.getByRole("region", { name: "Nights booked" })).toContainText(
    percent(cell.nights.likely),
  );
  await expect(details.getByRole("region", { name: "Nearby listings" })).toContainText(
    `${count(cell.evidence)}listings within 1 km`,
  );
  await expect(details.getByRole("region", { name: "Typical model error" })).toContainText(
    percent(cell.typical_error, "en", 1),
  );
  await expect(details.getByText("Model predicted", { exact: true })).toHaveCount(2);
  await expect(details.getByText("Real listings", { exact: true })).toBeVisible();
  await expect(details.getByText("App calculated", { exact: true })).toBeVisible();
  await expect(details.getByText("Example data", { exact: true })).toBeVisible();
  await expect(details).toContainText("made up, not real results");
  await expect(details).not.toContainText("Across Tirana");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator("html")).toHaveClass(info.project.name.endsWith("dark") ? /dark/ : /light/);
  const folder = join(process.cwd(), "../docs/screenshots/task-35");
  await mkdir(folder, { recursive: true });
  await page.screenshot({ path: join(folder, `${info.project.name}.png`) });
  await details.getByRole("button", { name: "Close area details" }).click();
  await expect(details).toHaveCount(0);
  await canvas.click();
  await expect(details).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);
});

test("list sorts using the keyboard, selects another area and preserves uncertainty", async ({
  page,
}, info) => {
  await setup(page, false);
  const toggle = page.getByRole("button", { name: "Show as list" });
  await toggle.focus();
  await page.keyboard.press("Enter");
  const table = page.getByRole("table");
  const sort = table.getByRole("button", { name: "Price per night" });
  await sort.focus();
  await page.keyboard.press("Enter");
  await expect(table.getByRole("columnheader", { name: "Price per night" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  const first = grid.cells.toSorted(
    (a, b) => a.rate.likely - b.rate.likely || a.cell.localeCompare(b.cell),
  )[0];
  await expect(table.locator("tbody tr").first()).toContainText(first.cell);
  await page.keyboard.press("Enter");
  await expect(table.getByRole("columnheader", { name: "Price per night" })).toHaveAttribute(
    "aria-sort",
    "descending",
  );
  const last = grid.cells.toSorted(
    (a, b) => b.rate.likely - a.rate.likely || a.cell.localeCompare(b.cell),
  )[0];
  await expect(table.locator("tbody tr").first()).toContainText(last.cell);
  for (const [label, key] of [
    ["Nights booked", "nights"],
    ["Nearby listings", "evidence"],
    ["Typical model error", "typical_error"],
    ["Area", "cell"],
  ] as const) {
    await table.getByRole("button", { name: label, exact: true }).focus();
    await page.keyboard.press("Enter");
    const expected = grid.cells.toSorted((a, b) => {
      const left = key === "nights" ? a.nights.likely : a[key];
      const right = key === "nights" ? b.nights.likely : b[key];
      return (
        (typeof left === "number" && typeof right === "number"
          ? left - right
          : String(left).localeCompare(String(right))) || a.cell.localeCompare(b.cell)
      );
    })[0];
    await expect(table.locator("tbody tr").first()).toContainText(expected.cell);
  }
  await table.locator("thead").evaluate((element) => element.scrollIntoView({ block: "start" }));
  const folder = join(process.cwd(), "../docs/screenshots/task-35");
  await mkdir(folder, { recursive: true });
  await page.screenshot({ path: join(folder, `${info.project.name}-list.png`) });
  for (const uncertain of [true, false]) {
    const cell = grid.cells.find((entry) => entry.uncertain === uncertain)!;
    const button = select(page, cell.cell);
    await button.focus();
    await page.keyboard.press("Enter");
    const details = panel(page);
    await expect(details).toContainText(cell.cell);
    await expect(details.getByRole("status")).toHaveCount(uncertain ? 1 : 0);
    await expect(details.getByText("Example data", { exact: true })).toHaveCount(0);
    // The usual rhythm is that of all of Tirana, so it is the same in every area.
    await expect(details).toContainText(
      "Across Tirana, about 32% of the booked nights in our data are in June to August (27% to 38%)",
    );
    await details.getByRole("button", { name: "Close area details" }).click();
    await expect(button).toBeFocused();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("test here uses the new centre, preserves all flat and money fields and opens four results", async ({
  page,
}) => {
  const money = { purchasePrice: 123456.78, yearlyCosts: 3200, ownerCosts: 333.33, ownRent: 987.65 };
  await page.addInitScript(({ key, money }) => localStorage.setItem(key, JSON.stringify(money)), {
    key: MONEY_KEY,
    money,
  });
  const bodies: { url: string; body: Record<string, unknown> }[] = [];
  await page.route("**/api/predict-grid", async (route) => {
    bodies.push({ url: route.request().url(), body: route.request().postDataJSON() });
    await route.fulfill({ json: grid });
  });
  await page.route("**/api/predict", async (route) => {
    bodies.push({ url: route.request().url(), body: route.request().postDataJSON() });
    await route.fulfill({ json: prediction });
  });
  const original = queryToPlace(
    "bedrooms=3&guests=7&beds=4&baths=2.5&amenities=wifi+washer+pool&min_nights=3&cleaning_fee=45&lat=41.3&lng=19.8",
  );
  await page.goto(`/map?${placeToQuery(original)}`);
  await page.getByRole("button", { name: "Show as list" }).click();
  const cell = grid.cells[0];
  await select(page, cell.cell).click();
  await panel(page).getByRole("button", { name: "Test my flat here" }).click();
  await expect(page).toHaveURL(/\/simulate\?/);
  const [lat, lng] = cellToLatLng(cell.cell);
  const expected = { flat: original.flat, pin: { lat, lng } };
  expect(queryToPlace(new URL(page.url()).search)).toEqual(expected);
  await expect(page.getByRole("heading", { name: "Example prediction" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Prediction results", exact: true }).getByRole("region"),
  ).toHaveCount(4);
  expect(bodies.find((entry) => entry.url.endsWith("/api/predict"))?.body).toEqual(expected);
  expect(JSON.stringify(bodies)).not.toMatch(
    /purchasePrice|yearlyCosts|ownerCosts|ownRent|123456|987\.65|333\.33/,
  );
  expect(page.url()).not.toMatch(/purchasePrice|yearlyCosts|ownerCosts|ownRent/);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), MONEY_KEY)).toEqual(money);
  await page.goBack();
  await expect(page).toHaveURL(/\/map\?/);
  expect(queryToPlace(new URL(page.url()).search)).toEqual(expected);
});

test("list works without WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await setup(page);
  await expect(page.getByText(/This browser cannot draw the map/)).toBeVisible();
  await page.getByRole("button", { name: "Show as list" }).click();
  await select(page, grid.cells[0].cell).click();
  await expect(panel(page).getByRole("button", { name: "Test my flat here" })).toBeVisible();
});
