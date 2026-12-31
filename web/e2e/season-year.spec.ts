import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import { MONTH_NAMES } from "../lib/season";

const read = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const prediction: components["schemas"]["PredictAnswer"] = read("predict");
const example: components["schemas"]["SeasonAnswer"] = read("season");
const live = { ...example, example: false, model_version: "test" };
const located = "/simulate?lat=41.327&lng=19.819";

const year = (page: Page) => page.getByRole("region", { name: "Income over the year", exact: true });
const view = (page: Page, name: string) => year(page).getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.route("**/api/predict", (route) => route.fulfill({ json: { ...prediction, example: false } }));
  await page.route("**/api/similar", (route) => route.fulfill({ json: read("similar") }));
});

test("twelve months read as a chart and as a table, and match the yearly income on the card", async ({
  page,
}, info) => {
  const sent: unknown[] = [];
  await page.addInitScript(() =>
    localStorage.setItem("roostworth-money", JSON.stringify({ purchasePrice: 123456, yearlyCosts: 3200 })),
  );
  await page.route("**/api/season", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: live });
  });
  await page.goto(located);

  const chart = year(page).getByRole("img");
  await expect(chart).toHaveAccessibleName(
    /^Income over the year, .* February with €520, .* August with €1,395/,
  );
  await expect(chart.locator(".recharts-line-curve")).toBeVisible();
  await expect(chart.locator(".recharts-area-area")).toBeVisible();
  await expect(year(page)).toContainText(/^.*Summer, June to August, .* more than winter, .* against /);
  await expect(year(page).getByText("Model predicted", { exact: true })).toHaveCount(1);
  await expect(year(page)).toContainText(
    "Across Tirana, about 32% of the booked nights in our data are in June to August (27% to 38%), against 25%",
  );
  await expect(year(page).getByText("Real listings", { exact: true })).toHaveCount(1);
  await expect(year(page)).not.toContainText(/you will earn|guaranteed/i);

  const dir = join(process.cwd(), "../docs/screenshots/task-48");
  await mkdir(dir, { recursive: true });
  await year(page).screenshot({ path: join(dir, `${info.project.name}.png`) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await view(page, "Show as table").click();
  await expect(chart).toHaveCount(0);
  const rows = year(page).getByRole("row");
  await expect(rows).toHaveCount(13); // with the header
  const cells = await year(page).getByRole("row").locator("td:nth-child(2)").allTextContents();
  const total = cells.reduce((sum, text) => sum + Number(text.replace(/[€,]/g, "")), 0);
  const card = page.getByRole("region", { name: "Yearly income", exact: true });
  await expect(card).toContainText("€10,439");
  expect(Math.abs(total - 10439)).toBeLessThanOrEqual(6); // each month is rounded to a whole euro
  await expect(rows.nth(8)).toContainText(MONTH_NAMES[7]);
  await expect(rows.nth(8)).toContainText("€949 to €1,869");

  // The switch keeps the table, and pressing the active button again changes nothing.
  await view(page, "Nights").click();
  await expect(rows.nth(8)).toContainText("71%");
  await view(page, "Nights").click();
  await expect(view(page, "Nights")).toHaveAttribute("aria-pressed", "true");
  await view(page, "Price").click();
  await expect(rows.nth(8)).toContainText("€53 to €75");
  await view(page, "Show as chart").click();
  await expect(chart).toHaveAccessibleName(/^Price over the year, EUR per night/);

  expect(sent).toHaveLength(1);
  expect(Object.keys(sent[0] as object).sort()).toEqual(["flat", "pin"]);
  expect(JSON.stringify(sent)).not.toMatch(/123456|purchasePrice|yearlyCosts/);
});

test("example data, months that can stay empty and the stress test are named", async ({ page }) => {
  const months = example.months.map((month) => ({ ...month, nights: { ...month.nights, low: 0 } }));
  await page.route("**/api/season", (route) => route.fulfill({ json: { ...example, months } }));
  await page.goto(located);
  await expect(year(page).getByText("Example data", { exact: true })).toBeVisible();
  await expect(year(page)).toContainText("the month can stay empty");
  await expect(year(page)).not.toContainText("Across Tirana"); // a made-up summer is not shown as real
  await expect(year(page)).not.toContainText("stress test");
  await page.getByRole("button", { name: "Apply pessimistic preset" }).click();
  await expect(year(page)).toContainText("The stress test does not change this part.");
});

test("without the months the prediction stays, and they can be tried again", async ({ page }) => {
  let ready = false;
  await page.route("**/api/season", (route) =>
    ready
      ? route.fulfill({ json: live })
      : route.fulfill({ json: { ...live, months: live.months.slice(1) } }),
  );
  await page.goto(located);
  await expect(year(page).getByRole("alert")).toContainText("Months unavailable");
  await expect(page.getByRole("region", { name: "Yearly income", exact: true })).toContainText("€10,439");
  ready = true;
  await view(page, "Load the months again").click();
  await expect(year(page).getByRole("img")).toBeVisible();
  await expect(year(page).getByRole("alert")).toHaveCount(0);
});
