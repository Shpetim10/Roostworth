import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import { rentProfit } from "../lib/finance";
import { euro } from "../lib/format";

const fixture = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const prediction: components["schemas"]["PredictAnswer"] = fixture("predict");
const example: components["schemas"]["RentAnswer"] = fixture("rent-estimate");
const reference = { ...example, rent: { low: 720, likely: 900, high: 1080 } };
const located = "/simulate?lat=41.327&lng=19.819";
const comparison = (page: Page) => page.getByRole("region", { name: "Airbnb or a tenant", exact: true });
const monthly = (page: Page) =>
  comparison(page).getByRole("textbox", { name: "Monthly rent (€ / month)", exact: true });
const analysis = (page: Page) => page.getByRole("region", { name: "Your rent analysis", exact: true });
const verdict = (page: Page) => analysis(page).getByTestId("own-rent-verdict");
async function setup(page: Page, answer: unknown = reference, status = 200) {
  await page.addInitScript(() => {
    if (!localStorage.getItem("roostworth-money"))
      localStorage.setItem(
        "roostworth-money",
        JSON.stringify({ purchasePrice: 120000, yearlyCosts: 2500, ownerCosts: 300, ownRent: 1050 }),
      );
  });
  const sent: unknown[] = [];
  await page.route("**/api/predict", (route) => route.fulfill({ json: prediction }));
  await page.route("**/api/rent-estimate", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status, json: answer });
  });
  await page.goto(located);
  const option = page.getByRole("button", { name: "I know my price", exact: true });
  await option.focus();
  await page.keyboard.press("Enter");
  return sent;
}

test("1050 against 900 shows high but possible, 1.7 months, labels and accessible responsive layout", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const sent = await setup(page);
  await expect(verdict(page)).toContainText("High, but possible.");
  await expect(verdict(page)).toContainText("The extra stops paying off after 1.7 more empty months a year.");
  await expect(analysis(page).getByRole("region", { name: "Your monthly rent", exact: true })).toContainText(
    "€1,050.00",
  );
  await expect(
    analysis(page).getByRole("region", { name: "Reference monthly rent", exact: true }),
  ).toContainText("€720.00 to €1,080.00 / month");
  await expect(analysis(page)).toContainText("You entered");
  await expect(analysis(page)).toContainText("Reference estimate");
  await expect(analysis(page)).toContainText("App calculated");
  await expect(analysis(page)).toContainText("Example data");
  await expect(analysis(page)).toContainText("made-up example data");
  expect(sent).toEqual([{ type: "2+1", m2: null, pin: { lat: 41.327, lng: 19.819 }, features: [] }]);
  expect(page.url()).not.toMatch(/ownRent|1050|purchasePrice|ownerCosts/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator("html")).toHaveClass(info.project.name.endsWith("dark") ? /dark/ : /light/);
  const dir = join(process.cwd(), "../docs/screenshots/task-58");
  await mkdir(dir, { recursive: true });
  await analysis(page).screenshot({ path: join(dir, `${info.project.name}.png`) });
  expect(errors).toEqual([]);
});

test("all boundaries, yearly amount, zero, empty and invalid drafts update without stale conclusions", async ({
  page,
}) => {
  await setup(page);
  await expect(verdict(page)).toContainText("High, but possible.");
  for (const [amount, expected] of [
    ["809.99", "You may be leaving money on the table."],
    ["810", "In line with similar flats."],
    ["990", "In line with similar flats."],
    ["990.01", "High, but possible."],
    ["1080", "High, but possible."],
    ["1080.01", "Likely overpriced here."],
  ] as const) {
    await monthly(page).fill(amount);
    await expect(verdict(page)).toContainText(expected);
  }
  await monthly(page).fill("700");
  await expect(verdict(page)).toContainText("€2,400.00 / year");
  for (const value of ["-1", "abc", "1e999"]) {
    await monthly(page).fill(value);
    await expect(monthly(page)).toHaveAttribute("aria-invalid", "true");
    await expect(analysis(page)).toContainText("Correct the invalid monthly rent");
    await expect(verdict(page)).not.toContainText("leaving money");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("roostworth-money")!).ownRent)).toBe(
      700,
    );
  }
  await monthly(page).fill("");
  await expect(analysis(page)).toContainText("Enter your own monthly rent");
  await expect(verdict(page)).not.toContainText("overpriced");
  await monthly(page).fill("0");
  await expect(verdict(page)).toContainText("€10,800.00 / year");
});

test("entered rent wins over estimates and persists across navigation, reload and Back", async ({ page }) => {
  await setup(page);
  await expect(verdict(page)).toContainText("High, but possible.");
  await page.getByRole("button", { name: "Estimate it for me", exact: true }).click();
  await expect(page.getByRole("button", { name: "Use this rent", exact: true })).toBeDisabled();
  await expect(monthly(page)).toHaveValue("1050");
  await expect(comparison(page)).toContainText(`${euro(rentProfit(1050, 300)!, "en", 2)} / year`);
  await monthly(page).fill("0");
  await expect(page.getByRole("button", { name: "Use this rent" })).toBeDisabled();
  await monthly(page).fill("1050");
  await page.goto("/card?lat=41.327&lng=19.819");
  await page.goBack();
  await expect(monthly(page)).toHaveValue("1050");
  await page.reload();
  await expect(monthly(page)).toHaveValue("1050");
  await page.getByRole("button", { name: "I know my price", exact: true }).click();
  await expect(verdict(page)).toContainText("High, but possible.");
  await page.getByRole("button", { name: "Estimate it for me", exact: true }).click();
  await monthly(page).fill("");
  await page.getByRole("button", { name: "Use this rent", exact: true }).click();
  await expect(monthly(page)).toHaveValue("900");
  await expect(verdict(page)).not.toContainText("In line with similar flats.");
  await monthly(page).fill("1050");
  await expect(verdict(page)).toContainText("High, but possible.");
});

test("overpriced areas use only returned in-line zone names, with an honest no-match state", async ({
  page,
}) => {
  const cluster = example.other_clusters[0];
  await setup(page, {
    ...reference,
    other_clusters: [{ ...cluster, rent: { low: 900, likely: 1200, high: 1440 } }],
  });
  await expect(verdict(page)).toContainText("High, but possible.");
  await monthly(page).fill("1200");
  await expect(verdict(page)).toContainText("Likely overpriced here.");
  await expect(verdict(page)).toContainText(cluster.zones.join(", "));
  await expect(verdict(page)).toContainText("Example areas");
  await monthly(page).fill("2000");
  await expect(verdict(page)).toContainText("No area in the returned reference data");
});

test("unavailable, unsupported and zero references never produce financial conclusions", async ({ page }) => {
  await setup(page, { code: "service_unavailable" }, 503);
  await expect(analysis(page).getByRole("alert")).toContainText("unavailable");
  await expect(verdict(page)).not.toContainText("possible");
  await expect(monthly(page)).toHaveValue("1050");
  await page.route("**/api/rent-estimate", (route) =>
    route.fulfill({ json: { ...reference, rent: { low: 0, likely: 0, high: 0 } } }),
  );
  await analysis(page).getByRole("button", { name: "Get reference comparison" }).click();
  await expect(verdict(page)).toContainText("No usable reference estimate");
  await page.goto(`${located}&bedrooms=4`);
  await page.getByRole("button", { name: "I know my price", exact: true }).click();
  await expect(analysis(page).getByRole("alert")).toContainText("four or more bedrooms");
  await expect(analysis(page).getByRole("button", { name: "Get reference comparison" })).toBeDisabled();
});

test("size and public-input changes immediately invalidate the comparison; old results cannot reappear", async ({
  page,
}) => {
  await setup(page);
  await expect(verdict(page)).toContainText("High, but possible.");
  await page.getByRole("button", { name: "Estimate it for me", exact: true }).click();
  const size = page.getByRole("textbox", { name: "Apartment size (m², optional)" });
  await size.fill("9");
  await expect(verdict(page)).not.toContainText("High, but possible.");
  await expect(analysis(page).getByRole("button", { name: "Get reference comparison" })).toBeDisabled();
  await size.fill("80");
  await expect(analysis(page)).toContainText("Inputs changed");
  await analysis(page).getByRole("button", { name: "Get reference comparison" }).click();
  await expect(verdict(page)).toContainText("High, but possible.");
  await size.fill("9");
  await size.fill("80");
  await expect(verdict(page)).not.toContainText("High, but possible.");
});
