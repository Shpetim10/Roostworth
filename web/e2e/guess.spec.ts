import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import { AMENITIES } from "../lib/flat";

type Quiz = components["schemas"]["QuizAnswer"];

// The real flats of the quiz are not in Git. These are the made-up flat of the examples with other prices.
const example: Quiz = JSON.parse(readFileSync(join(process.cwd(), "../api/examples/quiz.json"), "utf8"));
const PRICES = [
  // real, model, baseline
  [50, 45, 40],
  [100, 80, 90],
  [40, 40, 60],
  [80, 60, 100],
  [25, 30, 35],
];
const flats: Quiz[] = PRICES.map(([real, likely, baseline], index) => ({
  ...example,
  number: index + 1,
  total: PRICES.length,
  flat: { ...example.flat, guests: index + 2 },
  real_rate: real,
  predicted_rate: { low: likely - 10, likely, high: likely + 15 },
  baseline_rate: baseline,
}));

/** Answers like the service. Without a number it is flat 3. Returns the numbers that were asked for. */
async function serve(page: Page, quiz = flats) {
  const asked: (string | null)[] = [];
  await page.route("**/api/quiz*", (route) => {
    const number = new URL(route.request().url()).searchParams.get("number");
    asked.push(number);
    return route.fulfill({ json: quiz[Number(number ?? Math.min(3, quiz.length)) - 1] });
  });
  return asked;
}

const input = (page: Page) => page.getByLabel("What does one night cost?");
// The input field is a group too, but without a price.
const prices = (page: Page) =>
  page
    .getByRole("region", { name: "Your turn" })
    .getByRole("group")
    .filter({ has: page.locator("[data-price]") });
const score = (page: Page, name: string) =>
  page.getByRole("region", { name: "Score" }).getByRole("row", { name }).getByRole("cell");
const presentation = (page: Page) => page.getByRole("dialog", { name: "Presentation view" });

/** Both names lie on the map, and not below the zoom buttons. */
const expectBothPlaces = (page: Page) =>
  expect
    .poll(() =>
      page.locator(".maplibregl-map").evaluate((map) => {
        const box = map.getBoundingClientRect();
        const names = [...map.querySelectorAll(".maplibregl-marker")].map((name) =>
          name.getBoundingClientRect(),
        );
        const buttons = [...map.parentElement!.querySelectorAll("button")]
          .filter((button) => button.ariaLabel?.startsWith("Zoom"))
          .map((button) => button.getBoundingClientRect());
        const inside = (a: DOMRect) =>
          a.left >= box.left && a.right <= box.right && a.top >= box.top && a.bottom <= box.bottom;
        const free = (a: DOMRect) =>
          buttons.every(
            (b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
          );
        return [buttons.length, ...names.map((name) => inside(name) && free(name))];
      }),
    )
    .toEqual([2, true, true]);

async function guess(page: Page, price: number) {
  await input(page).fill(`${price}`);
  await input(page).press("Enter");
}

test("five rounds without a flat twice, and then a new game", async ({ page }) => {
  const asked = await serve(page);
  await page.goto("/guess");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Round 1 of 5");
  await expect(score(page, "Average error")).toHaveText(["–", "–", "–"]);

  const seen: string[] = [];
  for (let round = 1; round <= 5; round++) {
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(`Round ${round} of 5`);
    await expect(input(page)).toBeVisible();
    seen.push(await page.getByRole("region", { name: "The flat" }).getByRole("heading").innerText());
    await expect(prices(page)).toHaveCount(0); // no price before the guess
    await guess(page, 52);
    await expect(prices(page)).toHaveCount(4);
    if (round < 5) {
      await expect(page.getByRole("button", { name: "Next flat" })).toBeFocused();
      await page.keyboard.press("Enter");
    }
  }
  expect(new Set(seen).size).toBe(5);
  expect(asked[0]).toBeNull();
  expect([...asked.slice(1)].sort()).toEqual(["1", "2", "4", "5"]);

  // Errors of 52 euros: 4, 48, 30, 35 and 108%. The model: 10, 20, 0, 25, 20%. The rule: 20, 10, 50, 25, 40%.
  await expect(score(page, "Average error")).toHaveText(["45%", "15%", "29%"]);
  // Flat 4 is a tie between the model and the rule.
  await expect(score(page, "Rounds won")).toHaveText(["1", "3", "2"]);
  await expect(page.getByRole("button", { name: "Next flat" })).toHaveCount(0);
  await expect(page.getByText("That was the last flat.")).toBeVisible();

  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Round 1 of 5");
  await expect(input(page)).toHaveValue("");
  await expect(score(page, "Rounds won")).toHaveText(["0", "0", "0"]);
});

test("shows the flat, then four prices with their sources", async ({ page }, info) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.origin !== "http://127.0.0.1:3100") outside.push(url.href);
  });
  await serve(page);
  await page.goto("/guess");
  const flat = page.getByRole("region", { name: "The flat" });
  await expect(flat).toContainText("1 bedroom, 4 guests");
  await expect(flat).toContainText("Shortest stay2 nights");
  await expect(flat).toContainText("Cleaning fee€10 per stay");
  await expect(flat).toContainText("Professional managerNot known");
  await expect(flat).toContainText("Wi-Fi, Air conditioning, Heating, TV");
  const markers = flat.locator(".maplibregl-marker");
  await expect(markers).toHaveText(["Skanderbeg Square", "This flat"]);
  await expectBothPlaces(page);

  await guess(page, 52);
  await expect(page.getByRole("status").filter({ hasText: "real price" })).toHaveText(
    "The real price is €40 per night. You were €12 off, our model €0 and the simple rule €20. Our model was closest.",
  );
  await expect(prices(page).nth(0)).toContainText("Real price€40per night");
  await expect(prices(page).nth(1)).toContainText("€52per night€12 off (30%)You entered");
  await expect(prices(page).nth(2)).toContainText(
    "Closest€40per nightRange €30 to €55€0 off (0%)Model predicted",
  );
  await expect(prices(page).nth(3)).toContainText("€60per night€20 off (50%)App calculated");
  // Made-up flats are never called real.
  await expect(page.locator("main").getByText("Example data", { exact: true })).toHaveCount(2);
  await expect(page.locator("main").getByText("Real listings", { exact: true })).toHaveCount(0);
  expect(outside).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const dir = join(process.cwd(), "../docs/screenshots/task-66");
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${info.project.name}.png`), fullPage: true });
});

test("real flats are labelled as real listings", async ({ page }) => {
  await serve(
    page,
    flats.map((flat) => ({ ...flat, example: false })),
  );
  await page.goto("/guess");
  await guess(page, 52);
  await expect(page.locator("main").getByText("Real listings", { exact: true })).toHaveCount(2);
  await expect(page.locator("main").getByText("Example data", { exact: true })).toHaveCount(0);
});

test("a wrong guess is explained, and no price is shown", async ({ page }) => {
  await serve(page);
  await page.goto("/guess");
  for (const wrong of ["", "0", "1001", "45.5", "cheap"]) {
    await input(page).fill(wrong);
    await input(page).press("Enter");
    await expect(page.getByText("Type a whole number from 1 to 1,000.")).toBeVisible();
    await expect(input(page)).toHaveAttribute("aria-invalid", "true");
    await expect(prices(page)).toHaveCount(0);
  }
  await input(page).fill("45");
  await expect(page.getByText("Type a whole number from 1 to 1,000.")).toHaveCount(0);
});

test("without the service it says what to check, and the score stays", async ({ page }) => {
  await serve(page);
  await page.goto("/guess");
  await guess(page, 40);
  await expect(score(page, "Rounds won")).toHaveText(["1", "1", "0"]);

  await page.route("**/api/quiz*", (route) => route.fulfill({ status: 503, json: { error: "not_built" } }));
  await page.getByRole("button", { name: "Next flat" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("data/processed/quiz.json");
  await expect(score(page, "Rounds won")).toHaveText(["1", "1", "0"]);

  await serve(page); // the newest route answers first
  await page.getByRole("button", { name: "Load the flat again" }).click();
  await expect(input(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Round 2 of 5");
});

test("whoever leaves the page and comes back finds the same round", async ({ page }) => {
  const asked = await serve(page);
  await page.goto("/guess");
  await expect(input(page)).toBeVisible();
  const leave = async () => {
    for (const [link, path] of [
      ["Accuracy", "/model"],
      ["Guess the price", "/guess"],
    ]) {
      const menu = page.getByRole("button", { name: "Toggle Sidebar" });
      if (page.viewportSize()!.width < 768) await menu.first().click();
      await page.getByRole("link", { name: link, exact: true }).click();
      await page.waitForURL(`**${path}`);
    }
    await expect(page.getByRole("heading", { level: 1, name: "Guess the price" })).toBeVisible();
  };
  // At once, while the map still loads. The score was there twice after that.
  await leave();
  await expect(input(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Score" })).toHaveCount(1);

  await guess(page, 52);
  await leave();
  await expect(prices(page)).toHaveCount(4);
  await expect(page.getByRole("region", { name: "Score" })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Round 1 of 5");
  expect(asked).toEqual([null]);
});

test("the presentation view fills the screen, and the game goes on in it", async ({ page }, info) => {
  const sizes = info.project.name.startsWith("desktop")
    ? [
        { width: 1280, height: 720 },
        { width: 1920, height: 1080 },
        { width: 1366, height: 650 },
      ]
    : [page.viewportSize()!];
  // All amenities, the longest list there can be.
  const full = flats.map((flat) => ({
    ...flat,
    flat: { ...flat.flat, min_nights: 28, cleaning_fee: 120, amenities: [...AMENITIES] },
  }));
  await serve(page, full);
  await page.goto("/guess");
  await guess(page, 50);
  await page.getByRole("button", { name: "Presentation view" }).click();
  const view = presentation(page);
  await expect(view.getByRole("group")).toHaveCount(4); // the round is still open
  await expect(view.getByRole("button", { name: "Next flat" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(input(page)).toBeFocused();
  await guess(page, 50);
  await expect(view.getByRole("button", { name: "Next flat" })).toBeFocused();
  await expect(view.getByRole("heading", { level: 2 })).toHaveText("Round 2 of 5");

  for (const size of sizes) {
    await page.setViewportSize(size);
    await expectBothPlaces(page);
    const measured = await view.evaluate((dialog) => {
      const box = dialog.getBoundingClientRect();
      const size = (element: Element) => parseFloat(getComputedStyle(element).fontSize);
      const parts = [...dialog.querySelectorAll("h2, h3, dl, table, [role=group], .maplibregl-map")].map(
        (part) => part.getBoundingClientRect(),
      );
      const overlaps = parts.some((a, index) =>
        parts
          .slice(index + 1)
          .some(
            (b) =>
              a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1,
          ),
      );
      return {
        box: [box.left, box.top, box.width, box.height],
        sideways: dialog.scrollWidth > dialog.clientWidth,
        down: dialog.scrollHeight > dialog.clientHeight,
        overlaps,
        prices: Math.min(...[...dialog.querySelectorAll("[data-price]")].map(size)) / innerHeight,
        text: size(dialog) / innerHeight,
      };
    });
    expect(measured.box, `${size.width}`).toEqual([0, 0, size.width, size.height]);
    expect(measured.sideways).toBe(false);
    expect(measured.overlaps).toBe(false);
    if (info.project.name.startsWith("desktop")) {
      expect(measured.down, "fits without scrolling").toBe(false);
      // On a picture of 1.5 m height: prices of 12 cm and text of 4 cm.
      expect(measured.prices).toBeGreaterThan(0.08);
      expect(measured.text).toBeGreaterThan(0.028);
    }
  }
  const dir = join(process.cwd(), "../docs/screenshots/task-66");
  await mkdir(dir, { recursive: true });
  await page.waitForTimeout(500); // the map draws its streets again after the new size
  await page.screenshot({ path: join(dir, `${info.project.name}-presentation.png`) });

  await page.keyboard.press("Escape");
  await expect(view).toHaveCount(0);
  await expect(prices(page)).toHaveCount(4);
  await expect(score(page, "Rounds won").first()).toBeVisible();
});
