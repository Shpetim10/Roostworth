import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { Report } from "../lib/report";

// The page is built from the real result of the final test, so the tests read the same file.
const report: Report = JSON.parse(readFileSync(join(process.cwd(), "../models/model_report.json"), "utf8"));
const percent = (share: number) => `${(Math.round(share * 1000) / 10).toFixed(1)}%`;
const region = (page: Page, name: string | RegExp) => page.getByRole("region", { name });
const headline = /^Learning from other cities, then adapting to Tirana, probably works best/;

test.beforeEach(({ page }) => page.goto("/model"));

test("the chart comes first and has the four versions, as bars and as a table", async ({ page }, info) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How accurate is it?");
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(headline);
  const chart = region(page, headline).getByRole("img");
  await expect(chart).toHaveAccessibleName(
    /^Average price error, .* Simple rule 27\.3% \(25\.4% to 31\.5%\)/,
  );

  // Each bar starts at zero and is as long as its error. The interval lies where its ends are.
  const rows = await chart.locator("[data-version]").evaluateAll((versions) =>
    versions.map((row) => {
      const bar = row.querySelector("[data-bar]")!.getBoundingClientRect();
      const interval = row.querySelector("[data-interval]")!.getBoundingClientRect();
      const from = (x: number) => x - bar.left;
      return { value: bar.width, low: from(interval.left), high: from(interval.right) };
    }),
  );
  expect(rows).toHaveLength(4);
  const scale = rows[2].value / report.versions[2].errors.rate_share.value;
  rows.forEach((row, index) => {
    const error = report.versions[index].errors.rate_share;
    for (const end of ["value", "low", "high"] as const)
      expect(Math.abs(row[end] - error[end] * scale)).toBeLessThanOrEqual(2);
  });
  await expect(chart.getByText("Used in the app")).toHaveCount(1);

  const dir = join(process.cwd(), "../docs/screenshots/task-65");
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${info.project.name}.png`), fullPage: true });

  await page.getByRole("button", { name: "Show as table" }).click();
  await expect(chart).toHaveCount(0);
  const table = region(page, headline).getByRole("row");
  await expect(table).toHaveCount(5);
  for (const [index, { errors }] of report.versions.entries())
    await expect(table.nth(index + 1)).toContainText(percent(errors.rate_share.value));
  await page.getByRole("button", { name: "Show as chart" }).click();
  await expect(chart).toBeVisible();
});

test("every miss is named, and nothing is called simply better", async ({ page }) => {
  await expect(region(page, headline)).toContainText(
    "1.7 points smaller than that of the simple rule (-0.8 to 4.9)",
  );
  await expect(region(page, headline)).toContainText("can still be luck");
  const gain = region(page, /^How much better/);
  await expect(gain.getByRole("row", { name: /^Price of the real price/ })).toContainText("Can be luck");
  await expect(gain.getByRole("row", { name: /hardly luck/ })).toContainText("Missed");
  await expect(gain.getByText("Missed")).toHaveCount(1);
  await expect(gain).toContainText("the lead is 2.0 points (-0.9 to 4.3)");
  await expect(region(page, /^Where is it less accurate/)).toContainText("weakest in the edge zone");
  await expect(region(page, /^Are blocked nights/)).toContainText("0 of 123 look suspicious");
  await expect(page.locator("main")).not.toContainText(/you will earn|guaranteed|example data/i);
});

test("ten worst flats with their reasons, and the limits", async ({ page }) => {
  const flats = region(page, /^Our ten worst/).getByRole("listitem");
  await expect(flats).toHaveCount(10);
  await expect(flats.first()).toContainText("3 bedrooms, 8 guests, edge");
  await expect(flats.first()).toContainText("€105 (€64 to €160)");
  await expect(flats.first()).toContainText("Its size alone more than doubles the predicted price.");
  await expect(region(page, /cannot tell/).getByRole("listitem")).toHaveCount(report.limits.length);
});

test("nothing is cut off sideways, and no service is asked", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  await page.reload();
  await expect(region(page, headline)).toBeVisible();
  expect(asked.filter((url) => url.includes("/api/") || !url.startsWith("http://127.0.0.1"))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const hidden = await page
    .locator("[data-slot=table-container]")
    .evaluateAll((tables) => tables.map((table) => table.scrollWidth - table.clientWidth));
  expect(Math.max(...hidden)).toBeLessThanOrEqual(0);
});
