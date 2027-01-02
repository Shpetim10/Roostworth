import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import type { Money } from "../lib/flat";

const read = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const predict: components["schemas"]["PredictAnswer"] = read("predict");
const season: components["schemas"]["SeasonAnswer"] = read("season");
const segment: components["schemas"]["SegmentAnswer"] = read("segment");
const estimate: components["schemas"]["RentAnswer"] = read("rent-estimate");

const located = "/card?lat=41.327&lng=19.819";
const MONEY: Money = { purchasePrice: 123456, yearlyCosts: 3200, ownerCosts: null, ownRent: 600 };
/** The same figures, as if they were no examples. */
const live = <T extends { example: boolean }>(answer: T): T => ({ ...answer, example: false });

const sheet = (page: Page) => page.getByRole("article", { name: "Decision Card" });
const part = (page: Page, name: string) => sheet(page).getByRole("region", { name, exact: true });

type Answers = { predict?: unknown; season?: unknown; segment?: unknown };

/** Answers like the service. Returns everything that was sent. */
async function serve(page: Page, answers: Answers = {}) {
  const sent: string[] = [];
  const all = { predict, season, segment, similar: read("similar"), "rent-estimate": estimate, ...answers };
  for (const [name, json] of Object.entries(all))
    await page.route(`**/api/${name}`, (route) => {
      sent.push(route.request().postData() ?? "");
      return route.fulfill({ json });
    });
  return sent;
}

async function setup(page: Page, money: Partial<Money> = {}, answers: Answers = {}) {
  await page.addInitScript(
    (value) => {
      if (!localStorage.getItem("roostworth-money"))
        localStorage.setItem("roostworth-money", JSON.stringify(value));
    },
    { ...MONEY, ...money },
  );
  return serve(page, answers);
}

test("one page with the flat, both profits, the risks and where every number comes from", async ({
  page,
}, info) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.origin !== "http://127.0.0.1:3100") outside.push(url.href);
  });
  const sent = await setup(page);
  await page.goto(located);

  const flat = part(page, "2 bedrooms, 4 guests");
  await expect(flat).toContainText("You entered");
  await expect(flat).toContainText("2 beds · 1 bath · stays from 1 night · cleaning fee €8 per stay");
  await expect(flat).toContainText("purchase price €123,456 · pin at 41.3270, 19.8190");
  await expect(flat).toContainText("Wi-Fi, Air conditioning, Washer");
  await expect(flat).toContainText(
    "centre zone, under 1 km from Skanderbeg Square, with 154 real flats within 1 km",
  );

  const result = part(page, "Airbnb leaves €159 more a year");
  await expect(result).toContainText("Range: from €1,659 less to €2,081 more");
  const airbnb = part(page, "Airbnb");
  await expect(airbnb).toContainText("€5,673");
  await expect(airbnb).toContainText("€3,855 to €7,595");
  await expect(airbnb).toContainText("Payback: 21.8 years (16.3 to 32.0 years)");
  await expect(airbnb).toContainText("€55 per night (€47 to €63), 52% of nights booked (44% to 60%)");
  await expect(airbnb.getByText("Model predicted", { exact: true })).toHaveCount(1);
  const tenant = part(page, "Tenant");
  await expect(tenant).toContainText("€5,514");
  await expect(tenant).toContainText("Payback: 22.4 years");
  await expect(tenant).toContainText("€600 rent a month You entered");
  await expect(result).toContainText("Airbnb wins above 51.1% of nights booked, about 186 a year");

  await expect(part(page, "What could go wrong").getByRole("listitem")).toHaveText([
    /^Too close to call: the yearly profits of Airbnb and a tenant are only 2\.8% apart\./,
  ]);
  await expect(part(page, "Rhythm of the year")).toContainText("about 32% of the booked nights");
  await expect(part(page, "You compete in")).toContainText("Large, higher price, shorter stays.");
  await expect(part(page, "You compete in")).toContainText("€53 per night");
  await expect(part(page, "In plain words")).toBeVisible();
  await expect(sheet(page)).toContainText("Data through 30 November 2026");
  await expect(sheet(page)).toContainText("Model version example");
  await expect(sheet(page)).toContainText("Estimates, not financial advice.");
  await expect(sheet(page)).not.toContainText(/guaranteed|you will earn/i);
  // Made-up figures are never called real.
  await expect(sheet(page)).toContainText("made-up values, not a prediction");
  await expect(sheet(page).getByText("Real listings", { exact: true })).toHaveCount(0);

  expect(sent.join()).not.toMatch(/123456|3200|600/);
  expect(page.url()).not.toMatch(/123456|3200/);
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const dir = join(process.cwd(), "../docs/screenshots/task-68");
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${info.project.name}.png`), fullPage: true });
});

test("an estimated rent keeps its range on the card, a typed one has none", async ({ page }) => {
  await setup(page, { ownRent: null }, {
    predict: live(predict),
    "rent-estimate": live(estimate),
  } as Answers);
  await page.goto(located.replace("/card", "/simulate"));
  await page.getByRole("button", { name: "Estimate it for me", exact: true }).click();
  await page.getByRole("button", { name: "Get rent estimate", exact: true }).click();
  await page.getByRole("button", { name: "Use this rent", exact: true }).click();
  await page.goto(located);
  const tenant = part(page, "Tenant");
  const { low, likely, high } = estimate.rent;
  const euro = (value: number) => `€${Math.round(value).toLocaleString("en-US")}`;
  await expect(tenant).toContainText(`${euro(likely)} rent a month (${euro(low)} to ${euro(high)})`);
  await expect(tenant).toContainText("Reference estimate");
  const profit = (rent: number) => euro(rent * 12 * 0.95 * 0.85 - 300);
  await expect(tenant).toContainText(`${profit(low)} to ${profit(high)}`);

  await page.goto(located.replace("/card", "/simulate"));
  await page.getByRole("textbox", { name: "Monthly rent (€ / month)", exact: true }).fill("750");
  await page.goto(located);
  await expect(tenant).toContainText("€750 rent a month You entered");
  await expect(tenant).not.toContainText(" to ");
});

test("at most three risks, the most serious first", async ({ page }) => {
  const area = {
    ...predict.area,
    distance_zone: "edge",
    evidence: 4,
    uncertain: true,
    typical_error: 0.3,
  };
  await setup(
    page,
    { purchasePrice: 400000, ownRent: 900 },
    { predict: { ...live(predict), area }, season: live(season), segment: live(segment) },
  );
  await page.goto(located);
  await expect(part(page, "A tenant leaves €2,748 more a year")).toBeVisible();
  await expect(part(page, "What could go wrong").getByRole("listitem")).toHaveText([
    "Even the better option, a tenant, needs 47.5 years to pay back the purchase price. App calculated",
    "We predict 52.0% of nights booked, but Airbnb needs 68.1% to match a tenant. App calculated",
    "Only 4 real flats are within 1 km, so the model is guessing more. Real listings",
  ]);
  await expect(sheet(page).getByText("Example data", { exact: true })).toHaveCount(0);
});

test("without money it says what is missing, and leads to the Simulator with the same flat", async ({
  page,
}) => {
  await setup(page, { purchasePrice: null, yearlyCosts: null, ownRent: null });
  await page.goto(`${located}&bedrooms=3`);
  await expect(part(page, "No result yet")).toContainText(
    "Missing: the purchase price, the yearly costs of Airbnb and the monthly rent.",
  );
  await expect(part(page, "What could go wrong")).toContainText(
    "Those about money need the missing numbers.",
  );
  await expect(sheet(page)).not.toContainText(/NaN|null|undefined|Payback/);
  await sheet(page).getByRole("link", { name: "Add in the Simulator" }).click();
  await expect(page).toHaveURL(/\/simulate\?.*bedrooms=3.*lat=41\.327/);
});

test("without a location it leads to the map", async ({ page }) => {
  const sent = await setup(page);
  await page.goto("/card");
  await expect(page.getByRole("heading", { name: "Choose a location first" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Choose on map" })).toHaveAttribute("href", "/map");
  expect(sent).toEqual([]);
});

test("figures of an earlier flat never stay on the card", async ({ page }) => {
  await setup(page);
  await page.goto(located);
  await expect(part(page, "2 bedrooms, 4 guests")).toBeVisible();

  await page.route("**/api/predict", (route) => route.fulfill({ status: 500, json: {} }));
  await page.evaluate(() => history.pushState(null, "", "/card?lat=41.327&lng=19.819&bedrooms=3"));
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator("main").getByRole("alert")).toContainText("Prediction unavailable");

  await serve(page); // the newest route answers first
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(part(page, "3 bedrooms, 4 guests")).toBeVisible();
});

test("a missing part is named, and the rest stays", async ({ page }) => {
  await setup(page);
  await page.route("**/api/segment", (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto(located);
  await expect(page.locator("main").getByRole("alert")).toContainText("A part of the card is missing.");
  await expect(part(page, "You compete in")).toContainText("Not available");
  await expect(part(page, "Airbnb")).toContainText("€5,673");

  await page.route("**/api/segment", (route) => route.fulfill({ json: segment }));
  await page.getByRole("button", { name: "Load it again" }).click();
  await expect(part(page, "You compete in")).toContainText("Large, higher price");
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
});
