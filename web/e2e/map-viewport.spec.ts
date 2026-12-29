import { expect, type Page, test } from "@playwright/test";
import type { GeoJSONSource, Map as MapLibre } from "maplibre-gl";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Grid } from "../lib/prediction";
import { BASEMAP_BOUNDS } from "../lib/map-view";

const grid: Grid = JSON.parse(readFileSync(join(process.cwd(), "../api/examples/predict-grid.json"), "utf8"));

/** Inspect the existing instance in the test only; no global/debug API in production. */
async function frame(page: Page) {
  return page.evaluate(async () => {
    const node = document.querySelector<HTMLElement>("[data-geographic-detail]");
    if (!node) return null;
    type Hook = { memoizedState: unknown; next: Hook | null };
    type Fiber = { memoizedState: Hook | null; return: Fiber | null };
    const key = Object.keys(node).find((key) => key.startsWith("__reactFiber"));
    if (!key) return null;
    let fiber: Fiber | null = (node as unknown as Record<string, Fiber>)[key];
    let map: MapLibre | undefined;
    for (let depth = 0; fiber && depth < 25; depth++, fiber = fiber.return) {
      for (let hook = fiber.memoizedState; hook; hook = hook.next) {
        const candidate = hook.memoizedState;
        if (candidate && typeof candidate === "object" && "getStyle" in candidate) {
          map = candidate as MapLibre;
          break;
        }
      }
      if (map) break;
    }
    if (!map?.loaded()) return null;
    const data = await map.getSource<GeoJSONSource>("cells")?.getData();
    if (!data || data.type !== "FeatureCollection") return null;
    const points = data.features.flatMap(({ geometry }) =>
      geometry.type === "Polygon"
        ? geometry.coordinates[0].map(([lng, lat]) => map!.project([lng, lat]))
        : [],
    );
    if (!points.length) return null;
    const width = map.getCanvas().clientWidth,
      height = map.getCanvas().clientHeight;
    return {
      ids: data.features.map(({ properties }) => String(properties?.cell)).sort(),
      width,
      height,
      availableWidth: node.parentElement!.parentElement!.clientWidth,
      zoom: map.getZoom(),
      minimum: map.getMinZoom(),
      bounds: map.getBounds().toArray(),
      margins: [
        Math.min(...points.map(({ x }) => x)),
        Math.min(...points.map(({ y }) => y)),
        width - Math.max(...points.map(({ x }) => x)),
        height - Math.max(...points.map(({ y }) => y)),
      ],
    };
  });
}

test("full-width frame retains every H3 polygon at initial, minimum, reset and responsive sizes", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.route("**/api/predict-grid", (route) => route.fulfill({ json: grid }));
  await page.goto("/map");
  const check = async () => {
    let view = await frame(page);
    await expect
      .poll(
        async () => {
          view = await frame(page);
          return view?.ids.length === grid.cells.length && Math.min(...view.margins) >= 17;
        },
        { timeout: 30_000 },
      )
      .toBe(true);
    if (!view) throw new Error("Map did not finish painting the prediction polygons");
    expect(view.ids).toEqual(grid.cells.map(({ cell }) => cell).sort());
    expect(Math.abs(view.width - view.availableWidth)).toBeLessThanOrEqual(2);
    expect(Math.min(...view.margins)).toBeGreaterThanOrEqual(17);
    expect(view.bounds[0][0]).toBeGreaterThanOrEqual(BASEMAP_BOUNDS[0] - 1e-6);
    expect(view.bounds[0][1]).toBeGreaterThanOrEqual(BASEMAP_BOUNDS[1] - 1e-6);
    expect(view.bounds[1][0]).toBeLessThanOrEqual(BASEMAP_BOUNDS[2] + 1e-6);
    expect(view.bounds[1][1]).toBeLessThanOrEqual(BASEMAP_BOUNDS[3] + 1e-6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    return view;
  };
  const initial = await check();
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  const out = page.getByRole("button", { name: "Zoom out", exact: true });
  while (await out.isEnabled()) await out.click();
  const minimum = await check();
  expect(minimum.zoom).toBeCloseTo(minimum.minimum, 4);
  await page.getByRole("button", { name: "Reset view", exact: true }).click();
  expect((await check()).zoom).toBeCloseTo(initial.zoom, 4);
  await page.setViewportSize({ width: 1440, height: 650 });
  await expect.poll(async () => (await frame(page))?.width).toBeGreaterThan(initial.width);
  const wide = await check();
  expect(wide.height).toBeGreaterThan(650);
  expect(wide.width).toBeGreaterThan(wide.height);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(async () => (await frame(page))?.width).toBeLessThan(375);
  await check();
  await page.evaluate(() => scrollTo(0, 0));
  await page.mouse.move(180, 20);
  await page.mouse.wheel(0, 150);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});
