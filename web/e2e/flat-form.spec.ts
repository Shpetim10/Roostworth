import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

async function openForm(page: Page) {
  const summary = page.getByRole("button", { name: /^(Studio|\d+ bedrooms?), \d+ guests?$/ });
  if (
    (page.viewportSize()?.width ?? 1280) < 768 &&
    !(await page.getByRole("dialog", { name: "Edit your flat", exact: true }).isVisible())
  ) {
    await expect(summary).toBeVisible();
    await summary.click();
  }
  await expect(page.getByRole("textbox", { name: "Guests", exact: true })).toBeVisible();
}

async function closeForm(page: Page) {
  if (await page.getByRole("dialog", { name: "Edit your flat", exact: true }).isVisible()) {
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Edit your flat", exact: true })).toBeHidden();
  }
}

async function navigate(page: Page, name: "Map" | "Simulator") {
  await closeForm(page);
  const link = page.getByRole("link", { name, exact: true });
  if (!(await link.isVisible())) await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await page.getByRole("link", { name, exact: true }).click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: name === "Map" ? "Where would this flat earn most?" : "What would this flat earn?",
      exact: true,
    }),
  ).toBeVisible();
  await openForm(page);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/map");
  await openForm(page);
});

test("edits supported fields and all amenities through the shared contract", async ({ page }) => {
  await page.getByRole("combobox", { name: "Bedrooms", exact: true }).click();
  await page.getByRole("option", { name: "Studio", exact: true }).click();
  await page.getByRole("textbox", { name: "Guests", exact: true }).fill("6");
  await page.getByRole("textbox", { name: "Beds", exact: true }).fill("3");
  await page.getByRole("textbox", { name: "Bathrooms", exact: true }).fill("1.5");
  await page.getByRole("checkbox", { name: "Air conditioning", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Air conditioning", exact: true })).not.toBeChecked();
  await page.getByRole("button", { name: "More details" }).click();
  await page.getByRole("textbox", { name: "Minimum stay (nights)", exact: true }).fill("3");
  await page.getByRole("textbox", { name: "Cleaning fee (€ / stay)", exact: true }).fill("12.5");
  await page.getByRole("checkbox", { name: "Elevator", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Elevator", exact: true })).toBeChecked();
  await expect.poll(() => new URL(page.url()).searchParams.get("cleaning_fee")).toBe("12.5");
  const query = new URL(page.url()).searchParams;
  expect(Object.fromEntries(query)).toMatchObject({
    bedrooms: "0",
    guests: "6",
    beds: "3",
    baths: "1.5",
    min_nights: "3",
  });
  expect(query.get("amenities")).toContain("elevator");
  expect(query.get("amenities")).not.toContain("air_conditioning");
  expect(query.has("professional_management")).toBe(false);
  await expect(page.getByRole("checkbox")).toHaveCount(30);
});

test("minimum stay and cleaning fee start with a value and can be cleared", async ({ page }) => {
  const stay = page.getByRole("textbox", { name: "Minimum stay (nights)", exact: true });
  const fee = page.getByRole("textbox", { name: "Cleaning fee (€ / stay)", exact: true });
  // Visible while the section is still closed.
  await expect(page.getByText("Minimum stay: 1 night. Cleaning fee: €8 per stay.")).toBeVisible();
  await page.getByRole("button", { name: "More details" }).click();
  await expect(stay).toHaveValue("1");
  await expect(fee).toHaveValue("8");
  await stay.fill("");
  await fee.fill("");
  await expect(page.getByText("Minimum stay: not given. Cleaning fee: not given.")).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("cleaning_fee")).toBe("");
  await page.reload();
  await openForm(page);
  await expect(page.getByText("Minimum stay: not given. Cleaning fee: not given.")).toBeVisible();
  await page.getByRole("button", { name: "More details" }).click();
  await expect(stay).toHaveValue("");
  await expect(fee).toHaveValue("");
});

test("invalid drafts leave the last valid shared values intact", async ({ page }) => {
  await page.getByRole("textbox", { name: "Guests", exact: true }).fill("5");
  await page.getByRole("textbox", { name: "Guests", exact: true }).fill("17");
  await expect(page.getByRole("textbox", { name: "Guests", exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByText("Enter a whole number of guests from 1 to 16.")).toBeVisible();
  expect(new URL(page.url()).searchParams.get("guests")).toBe("5");
  await page.getByRole("textbox", { name: "Bathrooms", exact: true }).fill("1.3");
  await expect(page.getByText("Enter bathrooms from 0.5 to 6, in steps of 0.5.")).toBeVisible();
  expect(new URL(page.url()).searchParams.get("baths")).toBe("1");
  await page.getByRole("textbox", { name: "Beds", exact: true }).fill("");
  await expect(page.getByRole("textbox", { name: "Beds", exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await page.getByRole("textbox", { name: "Purchase price (€)", exact: true }).fill("123456.78");
  await page.getByRole("textbox", { name: "Purchase price (€)", exact: true }).fill("-1");
  await expect(page.getByText("Enter €0 or more, or leave this blank.")).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("roostworth-money") ?? "{}").purchasePrice),
  ).toBe(123456.78);
  await page.getByRole("textbox", { name: "Guests", exact: true }).fill("4");
  await expect(page.getByText("Enter a whole number of guests from 1 to 16.")).toHaveCount(0);
});

test("navigation, refresh, Back and a copied address preserve valid property information", async ({
  page,
  context,
}) => {
  await page.getByRole("textbox", { name: "Guests", exact: true }).fill("7");
  await page.getByRole("checkbox", { name: "Kitchen", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Kitchen", exact: true })).toBeChecked();
  await navigate(page, "Simulator");
  await expect(page.getByRole("textbox", { name: "Guests", exact: true })).toHaveValue("7");
  await expect(page.getByRole("checkbox", { name: "Kitchen", exact: true })).toBeChecked();
  await closeForm(page);
  await page.reload();
  await openForm(page);
  await expect(page.getByRole("textbox", { name: "Guests", exact: true })).toHaveValue("7");
  await navigate(page, "Map");
  await closeForm(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/simulate\?/);
  await openForm(page);
  await expect(page.getByRole("textbox", { name: "Guests", exact: true })).toHaveValue("7");
  const copied = await context.newPage();
  await copied.goto(page.url());
  await openForm(copied);
  await expect(copied.getByRole("textbox", { name: "Guests", exact: true })).toHaveValue("7");
  await copied.close();
});

test("money survives navigation and reload without reaching requests or query parameters", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(`${request.url()} ${request.postData() ?? ""}`));
  await page.getByRole("textbox", { name: "Purchase price (€)", exact: true }).fill("123456.78");
  await page.getByRole("textbox", { name: "Yearly costs (€ / year)", exact: true }).fill("3456.78");
  await page.getByRole("textbox", { name: "Own monthly rent (€ / month)", exact: true }).fill("987.65");
  await navigate(page, "Simulator");
  await expect(page.getByRole("textbox", { name: "Yearly costs (€ / year)", exact: true })).toHaveValue(
    "3456.78",
  );
  await closeForm(page);
  await page.reload();
  await openForm(page);
  await expect(page.getByRole("textbox", { name: "Purchase price (€)", exact: true })).toHaveValue(
    "123456.78",
  );
  await expect(page.getByRole("textbox", { name: "Own monthly rent (€ / month)", exact: true })).toHaveValue(
    "987.65",
  );
  expect(page.url()).not.toMatch(/purchasePrice|yearlyCosts|ownRent|123456|3456|987\.65/);
  expect(requests.join("\n")).not.toMatch(/purchasePrice|yearlyCosts|ownRent|123456\.78|3456\.78|987\.65/);
  await page.getByRole("textbox", { name: "Own monthly rent (€ / month)", exact: true }).fill("");
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("roostworth-money") ?? "{}").ownRent),
  ).toBeNull();
});

test("keyboard controls work and the mobile Sheet traps and returns focus", async ({ page, isMobile }) => {
  const bedrooms = page.getByRole("combobox", { name: "Bedrooms", exact: true });
  await bedrooms.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect(bedrooms).toContainText("Studio");
  const slider = page.getByRole("slider", { name: "Adjust guest capacity" });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("textbox", { name: "Guests", exact: true })).toHaveValue("5");
  await page.getByRole("button", { name: "More details" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("checkbox", { name: "Elevator", exact: true }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: "Elevator", exact: true })).toBeChecked();
  if (isMobile) {
    await page.getByRole("button", { name: "Done", exact: true }).focus();
    await page.keyboard.press("Tab");
    expect(
      await page
        .getByRole("dialog", { name: "Edit your flat", exact: true })
        .evaluate((dialog) => dialog.contains(document.activeElement)),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Edit your flat", exact: true })).toBeHidden();
    await expect(page.getByRole("button", { name: "Studio, 5 guests" })).toBeFocused();
    await openForm(page);
    await closeForm(page);
    await expect(page.getByRole("dialog", { name: "Edit your flat", exact: true })).toBeHidden();
  }
});

test("shared fragments import the pin and browser money; unavailable storage is safe", async ({ page }) => {
  await page.goto(
    "/simulate#bedrooms=3&guests=6&beds=3&baths=2&amenities=wifi&lat=41.3275&lng=19.8187&purchasePrice=234567.89",
  );
  await expect(page).toHaveURL(/\/simulate\?bedrooms=3/);
  await openForm(page);
  await expect(page.getByRole("textbox", { name: "Guests", exact: true })).toHaveValue("6");
  await expect(page.getByRole("textbox", { name: "Purchase price (€)", exact: true })).toHaveValue(
    "234567.89",
  );
  await page.getByRole("textbox", { name: "Beds", exact: true }).fill("4");
  expect(new URL(page.url()).searchParams.get("lat")).toBe("41.3275");
  expect(new URL(page.url()).searchParams.has("purchasePrice")).toBe(false);
  await closeForm(page);
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage unavailable");
      },
    }),
  );
  await page.goto("/map");
  await openForm(page);
  await page.getByRole("textbox", { name: "Purchase price (€)", exact: true }).fill("100000");
  await navigate(page, "Simulator");
  await expect(page.getByRole("textbox", { name: "Purchase price (€)", exact: true })).toHaveValue("100000");
});

test("both pages fit the viewport and match the active theme", async ({
  page,
  isMobile,
  colorScheme,
}, info) => {
  const directory = join(process.cwd(), "..", "docs", "screenshots", "task-22");
  await mkdir(directory, { recursive: true });
  for (const destination of ["Map", "Simulator"] as const) {
    if (destination === "Simulator") await navigate(page, destination);
    await expect(page.locator("html")).toHaveClass(colorScheme === "dark" ? /dark/ : /light/);
    // A modal correctly hides its background from the accessibility tree.
    await expect(page.locator("h1:visible")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const input of await page.getByRole("textbox").all()) {
      const bounds = await input.boundingBox();
      expect(bounds && bounds.width > 90).toBeTruthy();
    }
    await page.screenshot({
      path: join(directory, `${info.project.name}-${destination.toLowerCase()}.png`),
      fullPage: true,
    });
    if (isMobile) {
      await page
        .getByRole("textbox", { name: "Own monthly rent (€ / month)", exact: true })
        .scrollIntoViewIfNeeded();
      await page.screenshot({
        path: join(directory, `${info.project.name}-${destination.toLowerCase()}-money.png`),
        fullPage: true,
      });
      await closeForm(page);
      await page.screenshot({
        path: join(directory, `${info.project.name}-${destination.toLowerCase()}-closed.png`),
        fullPage: true,
      });
      await openForm(page);
    }
  }
});
