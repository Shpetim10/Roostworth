import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";

const read = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const example: components["schemas"]["PredictAnswer"] = read("predict");
const live = { ...example, example: false, model_version: "test" };

const why = (page: Page) => page.getByRole("region", { name: "Why €55?", exact: true });
const upgrades = (page: Page) => page.getByRole("region", { name: "Upgrades", exact: true });
const names = (page: Page) => upgrades(page).getByRole("heading", { level: 3 }).allTextContents();
const cost = (page: Page, name: string) =>
  upgrades(page).getByRole("textbox", { name: `Cost of ${name} (€)`, exact: true });

async function open(page: Page, answer: unknown = live) {
  const sent: string[] = [];
  await page.route("**/api/predict", (route) => {
    sent.push(route.request().postData() ?? "");
    return route.fulfill({ json: answer });
  });
  await page.route("**/api/similar", (route) => route.fulfill({ json: read("similar") }));
  await page.goto("/simulate?lat=41.327&lng=19.819");
  await expect(upgrades(page)).toBeVisible();
  return sent;
}

test("the price steps read as a chart and as a table", async ({ page }, info) => {
  await open(page);
  const chart = why(page).getByRole("img");
  await expect(chart).toHaveAccessibleName(/^From €46 per night .* to €55 for yours; .*\.$/);
  await expect(chart).toContainText("+€5.2");
  await expect(chart).toContainText("No free on-site parking");
  await expect(why(page).getByText("Model predicted", { exact: true })).toHaveCount(1);
  await expect(why(page)).toContainText("€47 to €63 per night");
  await expect(why(page)).toContainText("not from €0");

  // The last step ends at the line of the price, and up and down differ in colour.
  const steps = chart.locator('[data-bar="step"]');
  const last = (await steps.last().boundingBox())!;
  const price = (await chart.locator('[data-bar="price"]').last().boundingBox())!;
  expect(Math.abs(last.x - (price.x + price.width / 2))).toBeLessThan(3); // "everything else" goes down
  const colour = (index: number) => steps.nth(index).evaluate((bar) => getComputedStyle(bar).backgroundColor);
  expect(await colour(0)).not.toBe(await colour(3));

  const dir = join(process.cwd(), "../docs/screenshots/task-46");
  await mkdir(dir, { recursive: true });
  await why(page).screenshot({ path: join(dir, `${info.project.name}-why.png`) });
  await cost(page, "dishwasher").fill("400");
  await cost(page, "dishwasher").blur();
  await upgrades(page).screenshot({ path: join(dir, `${info.project.name}-upgrades.png`) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await why(page).getByRole("button", { name: "Show as table" }).click();
  const rows = why(page).getByRole("row");
  await expect(rows).toHaveCount(12); // the header, both ends and nine steps
  await expect(rows.nth(1)).toContainText("€46");
  await expect(rows.last()).toContainText("€55");
  await expect(chart).toHaveCount(0);
  await why(page).getByRole("button", { name: "Show as chart" }).click();
  await expect(chart).toBeVisible();
});

test("upgrades show only gains and sort by gain per euro, without sending the costs", async ({ page }) => {
  const sent = await open(page);
  // First only what an owner can buy.
  const view = (name: string) => upgrades(page).getByRole("button", { name, exact: true });
  await expect(view("You can buy")).toHaveAttribute("aria-pressed", "true");
  expect(await names(page)).toEqual([
    "Dishwasher",
    "Dryer",
    "Coffee maker",
    "Kitchen",
    "Dedicated workspace",
  ]);
  await cost(page, "kitchen").fill("321");
  await view("All missing").click();
  await expect(cost(page, "kitchen")).toHaveValue("321"); // a cost stays when the view changes
  await cost(page, "kitchen").fill("");
  await cost(page, "kitchen").blur();
  expect(await names(page)).toEqual(["Pool", "Free on-site parking", "Gym", "Dishwasher", "Elevator"]);
  await expect(upgrades(page)).toContainText("Flats with this earn €953 more per year");
  await expect(upgrades(page)).not.toContainText(/you will earn|guaranteed/i);
  await upgrades(page).getByRole("button", { name: "Show 19 more" }).click();
  expect(await names(page)).toHaveLength(24);
  expect(await names(page)).not.toContain("Long-term stays allowed");
  await upgrades(page).getByRole("button", { name: "Show fewer" }).click();

  // The list keeps still while typing, and the next field keeps the focus when it sorts.
  await cost(page, "dishwasher").focus();
  await page.keyboard.type("6543");
  expect((await names(page))[0]).toBe("Pool");
  await page.keyboard.press("Tab");
  await expect(upgrades(page).getByRole("heading", { level: 3 }).first()).toHaveText("Dishwasher");
  await expect(cost(page, "elevator")).toBeFocused();
  await page.keyboard.type("100");
  await expect(upgrades(page)).toContainText("€5.39 a year per €1 spent");
  await cost(page, "elevator").blur();
  await expect(upgrades(page).getByRole("heading", { level: 3 }).first()).toHaveText("Elevator");

  await cost(page, "gym").fill("-1");
  await expect(cost(page, "gym")).toHaveAttribute("aria-invalid", "true");

  // Another flat asks again. The costs stay, and are not part of the request or the address.
  await page.evaluate(() => {
    const url = new URL(location.href);
    url.searchParams.set("bedrooms", "3");
    history.pushState(null, "", url);
  });
  await expect.poll(() => sent.length).toBe(2);
  await expect(cost(page, "dishwasher")).toHaveValue("6543");
  await view("All missing").click();
  expect((await names(page)).slice(0, 2)).toEqual(["Elevator", "Dishwasher"]);
  expect(sent.join() + page.url()).not.toContain("6543");
});

test("without a gain there is a sentence, and example data and the stress test are named", async ({
  page,
}) => {
  await open(page, { ...example, upgrades: [{ amenity: "pool", rate_gain: 3, income_gain: -4 }] });
  await expect(upgrades(page)).toContainText("The model finds no missing amenity");
  await expect(upgrades(page).getByRole("textbox")).toHaveCount(0);
  await expect(upgrades(page).getByRole("button")).toHaveCount(0);
  await expect(why(page).getByText("Example data", { exact: true })).toBeVisible();
  await expect(why(page)).not.toContainText("stress test");
  await page.getByRole("button", { name: "Apply pessimistic preset" }).click();
  await expect(why(page)).toContainText("The stress test does not change this part.");
});
