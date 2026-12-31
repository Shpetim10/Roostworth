import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";

const read = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const prediction: components["schemas"]["PredictAnswer"] = read("predict");
const example: components["schemas"]["SegmentAnswer"] = read("segment");
const live = { ...example, example: false, model_version: "test" };
const located = "/simulate?lat=41.327&lng=19.819";

const group = (page: Page) => page.getByRole("region", { name: "You compete in", exact: true });
const card = (page: Page, name: string) => group(page).getByRole("region", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.route("**/api/predict", (route) => route.fulfill({ json: { ...prediction, example: false } }));
  for (const name of ["season", "similar"])
    await page.route(`**/api/${name}`, (route) => route.fulfill({ json: read(name) }));
});

test("names the group with its typical price and stay, from the predicted price", async ({ page }, info) => {
  const sent: Record<string, unknown>[] = [];
  await page.addInitScript(() =>
    localStorage.setItem("roostworth-money", JSON.stringify({ purchasePrice: 123456, yearlyCosts: 3200 })),
  );
  await page.route("**/api/segment", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: live });
  });
  await page.goto(located);
  await expect(group(page)).toContainText(live.name);
  await expect(group(page)).toContainText(live.description);
  await expect(group(page)).toContainText("1,184 real listings in Tirana and similar cities");
  await expect(card(page, "Typical price")).toContainText("€53EUR per night");
  await expect(card(page, "Typical stay")).toContainText("3.2nights");
  for (const name of ["Typical price", "Typical stay"])
    await expect(card(page, name).getByText("Real listings", { exact: true })).toHaveCount(1);
  // A name describes the group, not each flat in it.
  await expect(group(page)).not.toContainText(/your flat is|you will earn|guaranteed/i);

  const dir = join(process.cwd(), "../docs/screenshots/task-53");
  await mkdir(dir, { recursive: true });
  await group(page).screenshot({ path: join(dir, `${info.project.name}.png`) });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole("button", { name: "Apply pessimistic preset" }).click();
  await expect(group(page)).toContainText("The stress test does not change this part.");
  expect(sent).toHaveLength(1);
  expect(Object.keys(sent[0]).sort()).toEqual(["flat", "pin", "rate"]);
  expect(sent[0].rate).toBe(prediction.rate.likely);
  expect(JSON.stringify(sent)).not.toMatch(/123456|purchasePrice|yearlyCosts/);
});

test("example data and an unknown stay are named", async ({ page }) => {
  await page.route("**/api/segment", (route) => route.fulfill({ json: { ...example, typical_stay: null } }));
  await page.goto(located);
  await expect(group(page).getByText("Example data", { exact: true })).toBeVisible();
  await expect(group(page)).toContainText("They are not real listings.");
  await expect(card(page, "Typical stay")).toContainText("Not known for this group.");
});

test("without the group the prediction stays, and it can be tried again", async ({ page }) => {
  let ready = false;
  await page.route("**/api/segment", (route) =>
    ready ? route.fulfill({ json: live }) : route.fulfill({ status: 500, json: {} }),
  );
  await page.goto(located);
  await expect(group(page).getByRole("alert")).toContainText("Group unavailable");
  await expect(page.getByRole("region", { name: "Yearly income", exact: true })).toContainText("€10,439");
  ready = true;
  await group(page).getByRole("button", { name: "Load the group again" }).click();
  await expect(card(page, "Typical price")).toContainText("€53");
  await expect(group(page).getByRole("alert")).toHaveCount(0);
});

test("real models: a small and a large flat compete in different groups", async ({ page }) => {
  const names: string[] = [];
  await page.unroute("**/api/predict");
  for (const flat of [
    "bedrooms=0&guests=2&beds=1&amenities=wifi",
    "bedrooms=3&guests=8&beds=5&baths=2&amenities=wifi+washer+tv+kitchen+heating+air_conditioning+elevator",
  ]) {
    await page.goto(`/simulate?${flat}&lat=41.336&lng=19.819`);
    await expect(card(page, "Typical price")).toContainText("€");
    names.push(await group(page).locator("p").first().innerText());
  }
  expect(names).toEqual(["Small, few amenities, lower price", "Large, higher price, shorter stays"]);
});
