import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import { AMENITIES, type Money } from "../lib/flat";

const read = (name: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `../api/examples/${name}.json`), "utf8"));
const predict: components["schemas"]["PredictAnswer"] = read("predict");

const located = "/card?lat=41.327&lng=19.819";
const MONEY: Money = { purchasePrice: 123456, yearlyCosts: 3200, ownerCosts: 450, ownRent: 600 };
const RENT = { value: 600, source: "reference", low: 480, high: 720 };

/** Every line of this card is as long as it can get. The figures are made up. */
const LONGEST = {
  address: `/card?bedrooms=6&guests=16&beds=16&baths=2.5&min_nights=30&cleaning_fee=200&lat=41.346&lng=19.78&amenities=${AMENITIES.join("+")}`,
  money: { purchasePrice: 1260000, yearlyCosts: 13200, ownerCosts: 1250, ownRent: 1800 },
  rent: { value: 1800, source: "example-reference", low: 1440, high: 2160 },
  predict: {
    ...predict,
    rate: { low: 109, likely: 181, high: 279 },
    nights: { low: 0.09, likely: 0.39, high: 0.69 },
    income: { low: 3600, likely: 15700, high: 30081 },
    area: { ...predict.area, distance_zone: "middle", evidence: 9, uncertain: true, typical_error: 0.245 },
  },
};

const sheet = (page: Page) => page.getByRole("article", { name: "Decision Card" });
const save = (page: Page) => page.getByRole("button", { name: "Save as PDF" });
const copy = (page: Page) => page.getByRole("button", { name: "Copy link" });
const cardText = async (page: Page) => (await sheet(page).innerText()).replace(/\s+/g, " ");

/** Answers like the service. Returns every address and every body that was sent. */
async function serve(page: Page, answer: unknown = predict) {
  const sent: string[] = [];
  page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
  for (const name of ["predict", "season", "segment", "similar"])
    await page.route(`**/api/${name}`, (route) =>
      route.fulfill({ json: name === "predict" ? answer : read(name) }),
    );
  return sent;
}

async function seed(page: Page, money: Partial<Money>, rent?: object) {
  await page.addInitScript(
    ([money, rent]) => {
      localStorage.setItem("roostworth-money", JSON.stringify(money));
      if (rent) localStorage.setItem("roostworth-rent-source", JSON.stringify(rent));
    },
    [money, rent] as const,
  );
}

/** What the print window would make of the page. */
async function print(page: Page) {
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  const [width, height] = pdf
    .match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/)!
    .slice(1)
    .map(Number);
  return { pages: pdf.match(/\/Type\s*\/Page\b/g)!.length, width, height };
}

test("the longest card is one A4 page, black and burgundy on white, from every theme and size", async ({
  page,
}, info) => {
  await seed(page, LONGEST.money, LONGEST.rent);
  await serve(page, LONGEST.predict);
  await page.goto(LONGEST.address);
  await expect(
    sheet(page).getByRole("region", { name: "What could go wrong" }).getByRole("listitem"),
  ).toHaveCount(3);
  await expect(save(page)).toBeEnabled();

  const { pages, width, height } = await print(page);
  expect(pages).toBe(1);
  expect(width).toBeCloseTo(595, 0); // 210 mm
  expect(height).toBeCloseTo(842, 0); // 297 mm

  await page.emulateMedia({ media: "print" });
  await page.setViewportSize({ width: 794, height: 1123 });
  await expect(page.getByRole("navigation")).toHaveCount(0);
  for (const hidden of [
    page.locator('[data-slot="sidebar"]'),
    page.getByRole("heading", { level: 1 }),
    save(page),
    copy(page),
    sheet(page).getByText("A short summary arrives here"),
  ])
    await expect(hidden.filter({ visible: true })).toHaveCount(0);
  await expect(sheet(page).getByText("Decision Card", { exact: true })).toBeVisible();
  await expect(sheet(page)).toContainText("Estimates, not financial advice.");

  // Only these colours reach the paper. Nothing has a dark background, and no colour is half way to another.
  const colours = await page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (colour: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = colour;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data].join();
    };
    const ink = new Set<string>();
    const ground = new Set<string>();
    const sheet = document.querySelector("article")!;
    for (const element of [sheet, ...sheet.querySelectorAll("*")]) {
      const style = getComputedStyle(element);
      if (style.display === "none") continue;
      ink.add(rgba(style.color));
      if (parseFloat(style.borderTopWidth)) ink.add(rgba(style.borderTopColor));
      for (const paint of [style.fill, style.stroke])
        if (element instanceof SVGPolygonElement && paint !== "none") ink.add(rgba(paint));
      ground.add(rgba(style.backgroundColor));
    }
    for (const element of [document.documentElement, document.body])
      ground.add(rgba(getComputedStyle(element).backgroundColor));
    return { ink: [...ink].sort(), ground: [...ground].sort() };
  });
  expect(colours.ink).toEqual(["0,0,0,255", "104,31,53,255"]);
  expect(colours.ground).toEqual(["0,0,0,0", "255,255,255,255"]);

  if (!info.project.name.startsWith("desktop")) return; // The paper looks the same from every size.
  const dir = join(process.cwd(), "../docs/screenshots/task-69");
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${info.project.name}-paper.png`) });
});

test("the card keeps the proportions of an A4 page on the screen too", async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1280, "smaller screens break the lines earlier");
  await seed(page, LONGEST.money, { ...LONGEST.rent, source: "reference" });
  await serve(page, { ...LONGEST.predict, example: false });
  // Made-up figures carry a notice, which a real card does not have.
  for (const name of ["season", "segment"])
    await page.route(`**/api/${name}`, (route) => route.fulfill({ json: { ...read(name), example: false } }));
  await page.goto(LONGEST.address);
  await expect(save(page)).toBeEnabled();
  const { width, height } = (await sheet(page).boundingBox())!;
  expect(height).toBeLessThanOrEqual((width * 297) / 210);
});

test("Save as PDF opens the print window, and only for a complete card", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, {
      printed: 0,
      print: () => void ((window as never as { printed: number }).printed += 1),
    });
  });
  const printed = () => page.evaluate(() => (window as never as { printed: number }).printed);
  await seed(page, MONEY);
  await serve(page);
  let arrive = () => {};
  const waiting = new Promise<void>((resolve) => (arrive = resolve));
  await page.route("**/api/season", async (route) => {
    await waiting;
    await route.fulfill({ json: read("season") });
  });
  await page.goto(located);
  await expect(sheet(page)).toContainText("€5,673");
  await expect(save(page)).toBeDisabled(); // The rhythm of the year is still on its way.
  arrive();
  await save(page).click();
  expect(await printed()).toBe(1);
});

test("the link restores the same card in another browser, and its money is never sent", async ({
  page,
  browser,
  context,
}, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed(page, MONEY, RENT);
  await serve(page);
  await page.goto(`${located}&bedrooms=3&guests=5&baths=1.5&cleaning_fee=&amenities=wifi+pool`);
  await expect(
    page.getByText("The link contains the purchase price, the yearly costs and the monthly rent."),
  ).toBeVisible();
  await expect(copy(page)).toHaveAccessibleDescription(/purchase price/);
  await expect(save(page)).toBeEnabled();
  await copy(page).click();
  await expect(page.getByRole("status").filter({ hasText: "Link copied." })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain("#");
  expect(link.split("#")[0]).toBe("http://127.0.0.1:3100/card");
  const dir = join(process.cwd(), "../docs/screenshots/task-69");
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${info.project.name}-screen.png`) });

  const { viewport, colorScheme, isMobile, hasTouch } = info.project.use;
  const other = await browser.newContext({ viewport, colorScheme, isMobile, hasTouch });
  const opened = await other.newPage();
  const sent = await serve(opened);
  await opened.goto(link);
  await expect(save(opened)).toBeEnabled();
  const text = await cardText(opened);
  expect(text).toBe(await cardText(page));
  expect(text).toContain("€600 rent a month (€480 to €720) Reference estimate");
  expect(text).toContain("€450 a year, as you entered");
  expect(opened.url()).not.toMatch(/#|123456|3200|rent/i);
  expect(sent.join("\n")).not.toMatch(/123456|3200|450|rentSource|ownRent/);
  // It stays after a reload, without the link.
  await opened.reload();
  await expect(save(opened)).toBeEnabled();
  expect(await cardText(opened)).toBe(text);
  await other.close();
});

test("the note about the link follows the amounts", async ({ page }) => {
  await seed(page, { yearlyCosts: 3200 });
  await serve(page);
  await page.goto(located);
  await expect(
    page.getByText("The link contains the yearly costs. Everyone who has the link can see it."),
  ).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem("roostworth-money", "{}");
    dispatchEvent(new StorageEvent("storage", { key: "roostworth-money" }));
  });
  await expect(
    page.getByText("The link contains this flat and its location, and no amounts of money."),
  ).toBeVisible();
});

test("if the browser does not allow copying, the link can be copied by hand", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await seed(page, MONEY);
  await serve(page);
  await page.goto(located);
  await copy(page).click();
  await expect(page.getByText("The browser did not allow copying.")).toBeVisible();
  const field = page.getByRole("textbox", { name: "Link to this card" });
  await expect(field).toHaveValue(/^http:\/\/127\.0\.0\.1:3100\/card#.*purchasePrice=123456/);

  // The old link would show another flat.
  await page.evaluate(() => history.pushState(null, "", "/card?lat=41.327&lng=19.819&bedrooms=3"));
  await expect(sheet(page)).toContainText("3 bedrooms, 4 guests");
  await expect(field).toHaveCount(0);
});
