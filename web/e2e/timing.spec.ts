import { expect, type Page, type Route, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";

type Schemas = components["schemas"];
const read = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const predict: Schemas["PredictAnswer"] = read("predict");
const season: Schemas["SeasonAnswer"] = read("season");
const similar: Schemas["SimilarAnswer"] = read("similar");
const grid: Schemas["GridAnswer"] = read("predict-grid");
const segment: Schemas["SegmentAnswer"] = read("segment");
const located = "/simulate?lat=41.327&lng=19.819";

// Every made-up answer says in its figures for how many guests it is: 5 guests are €50, €5,000 and €50.
const exactly = (value: number) => ({ low: value, likely: value, high: value });
const ANSWERS: Record<string, (guests: number) => unknown> = {
  predict: (guests) => ({ ...predict, example: false, rate: exactly(guests * 10) }),
  season: (guests) => ({ ...season, example: false, summer_income: exactly(guests * 1000) }),
  similar: (guests) => ({
    ...similar,
    example: false,
    flats: similar.flats.map((flat) => ({ ...flat, rate: guests * 10, nights: 0.56 })),
  }),
  segment: (guests) => ({ ...segment, example: false, typical_rate: guests * 10 }),
  "predict-grid": (guests) => ({
    ...grid,
    example: false,
    cells: grid.cells.map((cell) => ({ ...cell, rate: exactly(guests * 10) })),
  }),
};

/** Answers with ANSWERS after a delay, or fails. Counts every request, from 1. */
async function serve(
  page: Page,
  plan: (name: string, guests: number, count: number) => { delay?: number; fail?: boolean },
) {
  let count = 0;
  for (const name of Object.keys(ANSWERS))
    await page.route(`**/api/${name}`, async (route: Route) => {
      const { guests } = route.request().postDataJSON().flat;
      const { delay = 0, fail = false } = plan(name, guests, ++count);
      await new Promise((resolve) => setTimeout(resolve, delay));
      const answer = fail
        ? { status: 500, json: { code: "service_error", message: "", field: null } }
        : { json: ANSWERS[name](guests) };
      await route.fulfill(answer).catch(() => {}); // the app may have cancelled it
    });
}

/** Changes the address as the form does, but at any speed and also behind the Sheet of small screens. */
const setGuests = (page: Page, guests: number) =>
  page.evaluate((guests) => {
    const url = new URL(location.href);
    url.searchParams.set("guests", String(guests));
    history.pushState(null, "", url);
  }, guests);

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const price = (page: Page) => region(page, "Price per night");
const year = (page: Page) => region(page, "Income over the year");
const flats = (page: Page) => region(page, "Similar flats");
const group = (page: Page) => region(page, "Typical price");
const marks = (page: Page) => page.getByText("Not updated", { exact: true });

type Seen = Record<"all" | "current", Record<string, number>>;

async function expectGuests(page: Page, guests: number) {
  await expect(price(page)).toContainText(`€${guests * 10}EUR`);
  await expect(year(page)).toContainText(`€${guests},000 (`);
  await expect(flats(page).getByRole("row").nth(1)).toContainText(`€${guests * 10}`);
  await expect(group(page)).toContainText(`€${guests * 10}EUR`);
}

/** Writes down every 10 ms which flat each panel shows: `all` of them, and those that look `current`, so
 * neither dimmed nor "Not updated". */
const watch = (page: Page) =>
  page.evaluate(() => {
    const seen: Seen[] = [];
    Object.assign(window, { seen });
    const number = (text: string | undefined) => Number(text?.replace(/\D/g, ""));
    setInterval(() => {
      const all: Record<string, number> = {};
      const current: Record<string, number> = {};
      const add = (name: string, element: Element | null | undefined, find: RegExp, per: number) => {
        const text = element?.textContent ?? "";
        const match = find.exec(text);
        if (!match) return;
        all[name] = number(match[1]) / per;
        if (!text.includes("Not updated") && !element!.closest('[aria-busy="true"]'))
          current[name] = all[name];
      };
      const section = (id: string) => document.getElementById(id)?.closest("section");
      add("results", document.querySelector('[aria-label="Prediction results"]'), /€(\d+)EUR per night/, 10);
      add("why", section("why-price"), /Why €(\d+)\?/, 10);
      add("year", section("season-year"), /: €([\d,]+) \(/, 1000);
      add("group", section("competition"), /€(\d+)EUR per night/, 10);
      add("similar", section("similar-flats"), /guests€(\d+?)56%/, 10);
      seen.push({ all, current });
    }, 10);
  });
/** The moments when panels showed different flats. */
const mixed = (page: Page, which: keyof Seen) =>
  page.evaluate(
    (which) =>
      (window as unknown as { seen: Seen[] }).seen
        .map((moment) => moment[which])
        .filter((panels) => new Set(Object.values(panels)).size > 1),
    which,
  );

test("slow answers that overtake each other: only the newest flat wins, in all panels at once", async ({
  page,
}) => {
  // The older the flat, the slower its answers. The panels of one flat take different times too.
  const extra: Record<string, number> = { predict: 0, season: 150, similar: 400, segment: 200 };
  await serve(page, (name, guests) => ({ delay: Math.max(0, 1600 - guests * 200) + extra[name] }));
  await page.goto(`${located}&guests=8`);
  await expectGuests(page, 8);
  await watch(page);

  for (const [guests, wait] of [
    [2, 400],
    [3, 100],
    [4, 350],
    [5, 30],
    [6, 300],
    [7, 0],
  ]) {
    await setGuests(page, guests);
    await page.waitForTimeout(wait);
  }
  // The last good figures stay, dimmed.
  const results = region(page, "Prediction results");
  await expect(results).toHaveAttribute("aria-busy", "true");
  await expect(results.getByRole("status")).toContainText("Updating…");
  await expectGuests(page, 8);
  const opacity = () =>
    price(page).evaluate((card) => {
      let value = 1;
      for (let at: Element | null = card; at; at = at.parentElement)
        value *= Number(getComputedStyle(at).opacity);
      return value;
    });
  await expect.poll(opacity).toBeCloseTo(0.6, 1);

  await expect(results).toHaveAttribute("aria-busy", "false");
  await expectGuests(page, 7);
  await expect.poll(opacity).toBe(1);
  await page.waitForTimeout(1500); // the answers for older flats would have arrived by now
  await expectGuests(page, 7);
  await expect(marks(page)).toHaveCount(0);
  expect(await mixed(page, "all")).toEqual([]);
});

test("a service that fails every third time never mixes two flats, and trying again repairs it", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await serve(page, (_, guests, count) => ({
    delay: (count * 97) % 300,
    fail: count > 3 && count % 3 === 0,
  }));
  await page.goto(`${located}&guests=1`);
  await expectGuests(page, 1);
  await watch(page);
  for (let guests = 2; guests <= 9; guests++) {
    await setGuests(page, guests);
    await page.waitForTimeout(guests % 2 ? 900 : 200);
  }
  const again = page.getByRole("button", { name: /^Update (results|months|similar flats|group figures)$/ });
  await expect(async () => {
    if (await again.count()) await again.first().click();
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    await expect(marks(page)).toHaveCount(0, { timeout: 100 });
    // Right after the click the marks are gone, but the answer is not there and can fail once more.
    await expect(price(page)).toContainText("€90EUR", { timeout: 1000 });
  }).toPass({ timeout: 30_000 });
  await expectGuests(page, 9);
  expect(await mixed(page, "current")).toEqual([]);
});

test("after a failure the last figures stay, marked, until trying again works", async ({ page }, info) => {
  let broken = ["predict"];
  await serve(page, (name, guests) => ({ fail: guests === 5 && broken.includes(name) }));
  await page.goto(located);
  await expectGuests(page, 4);
  await setGuests(page, 5);
  const alert = page.getByRole("alert").filter({ hasText: "Not updated." });
  await expect(alert).toHaveCount(1); // one message, although the months are not new either
  await expect(alert).toContainText("still belong to the flat before your last change");
  await expect(price(page)).toContainText("€40EUR");
  await expect(year(page)).toContainText("€4,000 (");
  for (const name of ["Airbnb or a tenant", "Why €40?", "Upgrades", "Income over the year", "You compete in"])
    await expect(region(page, name).getByText("Not updated", { exact: true })).toHaveCount(1);
  // The similar flats have their answer.
  await expect(flats(page).getByRole("row").nth(1)).toContainText("€50");
  await expect(flats(page).getByText("Not updated", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const dir = join(process.cwd(), "../docs/screenshots/task-49");
  await mkdir(dir, { recursive: true });
  await alert.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(dir, `${info.project.name}.png`) });

  broken = ["season"];
  await page.getByRole("button", { name: "Update results", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(price(page)).toContainText("€50EUR");
  await expect(year(page)).toContainText("€5,000 ("); // it was only waiting for the prediction
  await expect(marks(page)).toHaveCount(0);
});

test("months that fail alone are marked and do not claim to add up to the new year", async ({ page }) => {
  let broken = true;
  await serve(page, (name, guests) => ({ fail: broken && guests === 5 && name === "season" }));
  await page.goto(located);
  await expectGuests(page, 4);
  await expect(year(page)).toContainText("add up to the predicted yearly income");
  await setGuests(page, 5);
  await expect(price(page)).toContainText("€50EUR");
  await expect(marks(page)).toHaveCount(1);
  await expect(year(page)).toContainText("€4,000 (");
  await expect(year(page)).not.toContainText("add up to");
  broken = false;
  await page.getByRole("button", { name: "Update months", exact: true }).click();
  await expectGuests(page, 5);
  await expect(year(page)).toContainText("add up to the predicted yearly income");
  await expect(marks(page)).toHaveCount(0);
});

test("the map keeps the last answer while updating and after a failure", async ({ page }) => {
  let broken = true;
  await serve(page, (_, guests) => ({ delay: guests === 5 ? 700 : 0, fail: broken && guests === 6 }));
  await page.goto("/map");
  await page.getByRole("button", { name: "Show as list" }).click();
  const row = page.getByRole("row").nth(1);
  const map = page.locator('section[aria-labelledby="income-map"]');
  await expect(row).toContainText("€40");
  await setGuests(page, 5);
  await expect(map.getByRole("status")).toHaveText("Updating predictions…");
  await expect(row).toContainText("€40");
  await setGuests(page, 6);
  await expect(map.getByRole("alert")).toContainText("Not updated.");
  await expect(row).toContainText("€40");
  broken = false;
  await page.getByRole("button", { name: "Update predictions", exact: true }).click();
  await expect(row).toContainText("€60");
  await expect(map.getByRole("alert")).toHaveCount(0);
});

test("the same flat has the same real figures on the map and in the Simulator", async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() =>
    localStorage.setItem("roostworth-money", JSON.stringify({ yearlyCosts: 2500 })),
  );
  const mobile = page.viewportSize()!.width < 768;
  // The figures and the range of a card, without the text around them.
  const figures = async (name: string) => {
    const text = await region(page, name).innerText();
    return text.match(/-?€?[\d,.]*\d%?/g)!.slice(0, 3);
  };
  for (const [index, flat] of [
    "bedrooms=2&guests=4",
    "bedrooms=0&guests=2&beds=1&amenities=&min_nights=&cleaning_fee=",
    "bedrooms=3&guests=7&beds=4&baths=2.5&amenities=wifi+washer+pool&min_nights=3&cleaning_fee=45",
  ].entries()) {
    await page.goto(`/map?${flat}`);
    await page.getByRole("button", { name: "Airbnb or long-term", exact: true }).click();
    await page.getByRole("button", { name: "Show as list" }).click();
    await page
      .getByRole("button", { name: /^Select area/ })
      .nth(index * 20)
      .click();
    const panel = page.getByRole(mobile ? "dialog" : "complementary", { name: "Selected area", exact: true });
    await expect(panel).toBeVisible();
    const onMap = {
      price: await figures("Price per night"),
      nights: await figures("Nights booked"),
      profit: await figures("Airbnb annual net profit"),
      evidence: (await figures("Nearby listings"))[0],
      error: (await figures("Typical model error"))[0],
    };
    await panel.getByRole("button", { name: "Test my flat here" }).click();
    await expect(page.getByRole("heading", { name: "Prediction for your flat" })).toBeVisible();
    expect(await figures("Price per night")).toEqual(onMap.price);
    expect(await figures("Nights booked")).toEqual(onMap.nights);
    expect(await figures("Yearly profit")).toEqual(onMap.profit);
    const context = page.getByLabel("Prediction context");
    await expect(context).toContainText(`${onMap.evidence} real listings within 1 km`);
    await expect(context).toContainText(`zone: ${onMap.error};`);
  }
});
