import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import type { components } from "../lib/api-types";
import { legend } from "../lib/map";
import { compactLegend } from "../lib/map-rental";

const grid: components["schemas"]["GridAnswer"] = JSON.parse(
  readFileSync(join(process.cwd(), "../api/examples/predict-grid.json"), "utf8"),
);

test("compact legend, bounded zoom, reset and offline geographic context", async ({ page }, info) => {
  const external: string[] = [];
  let requests = 0;
  await page.route(
    (url) => url.protocol.startsWith("http") && url.origin !== "http://127.0.0.1:3100",
    (route) => {
      external.push(route.request().url());
      return route.abort();
    },
  );
  await page.route("**/api/predict-grid", (route) => {
    requests += 1;
    return route.fulfill({ json: grid });
  });
  await page.goto("/map");
  const canvas = page.locator("canvas.maplibregl-canvas");
  await expect(canvas).toBeVisible();
  const reset = page.getByRole("button", { name: "Reset view", exact: true });
  await expect(reset).toBeEnabled();
  const zoomOut = page.getByRole("button", { name: "Zoom out", exact: true });
  const homeAtMinimum = await zoomOut.isDisabled();
  const scale = page.getByRole("list", { name: "Legend", exact: true });
  await expect(scale.getByRole("listitem")).toHaveCount(5);
  await expect(page.getByText("Lower values", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Higher values", { exact: true })).toHaveCount(0);
  const boxes = await scale.getByRole("listitem").evaluateAll((items) =>
    items.map((item) => {
      const rect = item.getBoundingClientRect();
      return { x: rect.x, y: rect.y, right: rect.right };
    }),
  );
  expect(new Set(boxes.map((box) => box.y)).size).toBe(1);
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].x).toBeGreaterThan(boxes[i - 1].right);
  for (const name of ["income", "rate", "nights", "rent"] as const) {
    const labels = {
      income: "Yearly income",
      rate: "Price per night",
      nights: "Nights booked",
      rent: "Long-term rent",
    };
    await page.getByRole("button", { name: labels[name], exact: true }).click();
    expect(await scale.getByRole("listitem").allTextContents()).toEqual(
      legend(grid.cells, name).map(({ text }) => compactLegend(text)),
    );
    expect(
      await scale
        .getByRole("listitem")
        .evaluateAll((items) => items.map((item) => item.getAttribute("aria-label"))),
    ).toEqual(legend(grid.cells, name).map(({ text }) => text));
    const swatches = await scale
      .locator("li span[style]")
      .evaluateAll((items) => items.map((item) => getComputedStyle(item).backgroundColor));
    expect(new Set(swatches).size).toBe(5);
  }
  await page.getByRole("button", { name: "Yearly income", exact: true }).click();
  await expect(page.getByText(/^Hatched:/)).toBeVisible();
  const folder = join(process.cwd(), "../docs/screenshots/map-refinement");
  await mkdir(folder, { recursive: true });
  await page.waitForTimeout(800);
  await canvas.screenshot({ path: join(folder, `${info.project.name}-home.png`) });
  for (let i = 0; i < 12 && (await zoomOut.isEnabled()); i++) await zoomOut.click();
  await expect(zoomOut).toBeDisabled();
  await canvas.screenshot({ path: join(folder, `${info.project.name}-minimum.png`) });
  // Panning repeatedly at minimum zoom stays constrained by the offline coverage.
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Missing map");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 5, box.y + box.height - 5, { steps: 8 });
  await page.mouse.up();
  await reset.click();
  const zoomIn = page.getByRole("button", { name: "Zoom in", exact: true });
  for (let i = 0; i < 12 && (await zoomIn.isEnabled()); i++) await zoomIn.click();
  await expect(zoomIn).toBeDisabled();
  await canvas.screenshot({ path: join(folder, `${info.project.name}-maximum.png`) });
  await reset.click();
  await expect(zoomIn).toBeEnabled();
  // Wide viewports can already be at their minimum in the fitted home view.
  await expect.poll(() => zoomOut.isDisabled()).toBe(homeAtMinimum);
  expect(requests).toBe(1);
  expect(external).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
