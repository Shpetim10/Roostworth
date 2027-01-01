import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";

// The locked real report is the fixture; no manufactured replacement evaluation metrics.
const report: components["schemas"]["ModelReport"] = JSON.parse(
  readFileSync(join(process.cwd(), "../models/model_report.json"), "utf8"),
);
const percent = (value: number) => `${(value * 100).toFixed(2)}%`;
const euro = (value: number) =>
  `€${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const names = {
  baseline: "Baseline",
  tirana_only: "Tirana only",
  other_cities: "Other cities without Tirana tuning",
  other_cities_tuned: "Other cities with Tirana tuning",
};

test("the real Accuracy page renders chart intervals, themes and a full-width responsive layout", async ({
  page,
}, info) => {
  const errors: string[] = [];
  const apiRequests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request.url());
  });
  const response = await page.goto("/model");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "How accurate is it?", exact: true })).toBeVisible();
  const chart = page.getByRole("region", {
    name: "Price errors on flats the models had not seen",
    exact: true,
  });
  await expect(chart.locator(".recharts-bar-rectangle")).toHaveCount(4);
  await expect(chart.locator(".recharts-errorBar")).toHaveCount(4);
  await expect(chart.locator(".recharts-errorBar line")).toHaveCount(12);
  const axisFills = await chart.evaluate((element) => {
    // Recharts portals ticks to a separate SVG layer, outside the axis group.
    const labels = [...element.querySelectorAll("svg text")];
    const horizontal = labels.find((node) => node.textContent === "Baseline");
    const vertical = labels.find((node) => node.textContent === "0%");
    if (!horizontal || !vertical) throw new Error("Visible axis labels were not rendered");
    return { horizontal: getComputedStyle(horizontal).fill, vertical: getComputedStyle(vertical).fill };
  });
  expect(axisFills.vertical).toBe(axisFills.horizontal);
  const geometry = await chart.evaluate((element) => {
    const bars = [...element.querySelectorAll(".recharts-bar-rectangle path")];
    const whiskers = [...element.querySelectorAll(".recharts-errorBar")];
    return bars.map((bar, index) => {
      const y = Number(bar.getAttribute("y"));
      const height = Number(bar.getAttribute("height"));
      const lines = whiskers[index].querySelectorAll("line");
      return {
        base: y + height,
        height,
        high: Number(lines[0].getAttribute("y1")),
        low: Number(lines[2].getAttribute("y1")),
      };
    });
  });
  for (const [index, row] of report.versions.entries()) {
    const shape = geometry[index];
    const scale = shape.height / row.errors.rate_share.value;
    expect(Math.abs(shape.high - (shape.base - scale * row.errors.rate_share.high))).toBeLessThan(0.5);
    expect(Math.abs(shape.low - (shape.base - scale * row.errors.rate_share.low))).toBeLessThan(0.5);
    expect(shape.high).toBeGreaterThanOrEqual(0);
  }
  for (const row of report.versions) {
    await expect(chart.getByRole("img")).toHaveAccessibleName(
      new RegExp(percent(row.errors.rate_share.value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  }
  await expect(chart).toContainText("a clear improvement has not been established");
  await expect(chart).toContainText("Lower is better");
  await expect(page.getByText("Locked evaluation", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const chartBox = (await chart.boundingBox())!;
  const content = (await page
    .getByRole("heading", { name: "How accurate is it?", exact: true })
    .locator("..")
    .boundingBox())!;
  expect(Math.abs(chartBox.width - content.width)).toBeLessThan(2);
  expect(await page.locator("html").evaluate((node) => node.classList.contains("dark"))).toBe(
    info.project.name.endsWith("dark"),
  );
  expect(errors).toEqual([]);
  expect(apiRequests).toEqual([]);
  await mkdir("../docs/screenshots/task-65", { recursive: true });
  await chart.screenshot({ path: `../docs/screenshots/task-65/${info.project.name}-comparison.png` });
  await page.screenshot({
    path: `../docs/screenshots/task-65/${info.project.name}-page.png`,
    fullPage: true,
  });
});

test("the keyboard-accessible table preserves every comparison value and uncertainty interval", async ({
  page,
}) => {
  await page.goto("/model");
  const section = page.getByRole("region", {
    name: "Price errors on flats the models had not seen",
    exact: true,
  });
  const toggle = section.getByRole("button", { name: "Show as table", exact: true });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(section.getByRole("table")).toBeVisible();
  await expect(section.getByRole("button", { name: "Show as chart" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  for (const version of report.versions) {
    const row = section.getByRole("row").filter({ hasText: names[version.version] });
    await expect(row).toContainText(percent(version.errors.rate_share.value));
    await expect(row).toContainText(
      `${percent(version.errors.rate_share.low)} to ${percent(version.errors.rate_share.high)}`,
    );
    await expect(row).toContainText(euro(version.errors.rate_eur.value));
    await expect(row).toContainText(
      `${euro(version.errors.rate_eur.low)} to ${euro(version.errors.rate_eur.high)}`,
    );
    if (version.version === report.shipped) await expect(row).toContainText("Roostworth · In use");
  }
  await expect(section.getByRole("table")).toContainText("130.25%");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await section.getByRole("button", { name: "Show as chart", exact: true }).click();
  await expect(section.getByRole("img")).toBeVisible();
});

test("gains, coverage and location metrics match the final report without optimistic claims", async ({
  page,
}) => {
  await page.goto("/model");
  const price = page.getByRole("region", { name: "Price error reduction", exact: true });
  await expect(price).toContainText("1.72 pp");
  await expect(price).toContainText("-0.80 pp to 4.89 pp");
  await expect(price).toContainText("a clear improvement has not been established");
  await expect(
    page.getByRole("region", { name: "Booked nights error reduction", exact: true }),
  ).toContainText("2.22 pp");
  await expect(
    page.getByRole("region", { name: "Annual income error reduction", exact: true }),
  ).toContainText("€847.24");
  for (const [name, key] of [
    ["Prices inside their ranges", "rate"],
    ["Booked nights inside their ranges", "nights"],
    ["Annual income inside its range", "income"],
  ] as const) {
    const region = page.getByRole("region", { name, exact: true });
    await expect(region).toContainText(percent(report.coverage[key].value));
    await expect(region).toContainText(
      `${percent(report.coverage[key].low)} to ${percent(report.coverage[key].high)}`,
    );
    await expect(region.getByRole("meter")).toHaveAttribute(
      "aria-valuetext",
      percent(report.coverage[key].value),
    );
  }
  const zones = page.getByRole("region", { name: "Accuracy by location", exact: true });
  for (const zone of report.zones) {
    await expect(zones).toContainText(`${zone.flats} test flats`);
    await expect(zones).toContainText(percent(zone.errors.rate_share.value));
    await expect(zones).toContainText(
      `${percent(zone.errors.rate_share.low)} to ${percent(zone.errors.rate_share.high)}`,
    );
  }
  await expect(zones).toContainText("Smallest zone sample");
  await expect(page.getByRole("main")).not.toContainText("statistically superior");
});

test("the ten reviewed anonymous failures retain their order, saved error and hypotheses", async ({
  page,
}) => {
  await page.goto("/model");
  const section = page.getByRole("region", { name: "Where the model gets it wrong", exact: true });
  const toggle = section.getByRole("button", { name: "Show the ten cases", exact: true });
  await toggle.focus();
  await page.keyboard.press("Enter");
  const summaries = section.locator("summary");
  await expect(summaries).toHaveCount(10);
  for (const [index, flat] of report.worst_flats.entries()) {
    await expect(summaries.nth(index)).toContainText(`F${String(index + 1).padStart(2, "0")}`);
    await expect(summaries.nth(index)).toContainText(
      `${euro(flat.real_rate)} actual → ${euro(flat.predicted_rate.likely)} predicted`,
    );
  }
  await expect(summaries.nth(1)).toContainText("99.3%");
  await expect(summaries.nth(5)).toContainText("Underestimated by €116.51");
  await summaries.nth(5).focus();
  await page.keyboard.press("Enter");
  const sixth = section.locator("details").nth(5);
  await expect(sixth).toHaveAttribute("open", "");
  await expect(sixth).toContainText("Verified observations.");
  await expect(sixth).toContainText("Possible explanation.");
  await expect(sixth).toContainText("the specific cause is uncertain");
  await expect(section).toContainText("No addresses or coordinates are shown");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await section.getByRole("button", { name: "Hide the ten cases", exact: true }).click();
  await expect(summaries).toHaveCount(0);
});

test("zero flagged calendars are distinguished from missing results and limitations remain explicit", async ({
  page,
}) => {
  await page.goto("/model");
  const section = page.getByRole("region", { name: "Could blocked nights affect the results?", exact: true });
  await expect(section).toContainText("0 of 123 flagged");
  await expect(section).toContainText("in the tuning half");
  await expect(section).toContainText("both columns score exactly the same flats");
  await expect(section).toContainText("does not prove that no nights were blocked");
  const price = section.getByRole("row").filter({ hasText: "Price (%)" });
  await expect(price.getByRole("cell").nth(1)).toHaveText(
    percent(report.suspicious_calendars.all_flats.rate_share),
  );
  await expect(price.getByRole("cell").nth(2)).toHaveText(
    percent(report.suspicious_calendars.without_flagged.rate_share),
  );
  const limits = page.getByRole("region", { name: "What these results cannot tell us", exact: true });
  for (const limit of report.limits) await expect(limits).toContainText(limit);
  await expect(limits).toContainText("not confirmed future bookings");
  await expect(limits).toContainText(report.model_version);
  await expect(limits.locator("time")).toHaveAttribute("datetime", report.data_date);
});
