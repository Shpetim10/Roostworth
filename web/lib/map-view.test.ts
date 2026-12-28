import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import { DRAWN_MAP } from "./map";
import { BASEMAP_BOUNDS, CELL_OPACITY, HOME_BOUNDS, MAX_ZOOM, minimumMapZoom } from "./map-view";

test("display context surrounds but never changes supported prediction/pin bounds", () => {
  expect(DRAWN_MAP).toEqual([19.773, 41.29, 19.861, 41.354]);
  expect(BASEMAP_BOUNDS[0]).toBeLessThan(HOME_BOUNDS[0]);
  expect(BASEMAP_BOUNDS[1]).toBeLessThan(HOME_BOUNDS[1]);
  expect(BASEMAP_BOUNDS[2]).toBeGreaterThan(HOME_BOUNDS[2]);
  expect(BASEMAP_BOUNDS[3]).toBeGreaterThan(HOME_BOUNDS[3]);
  expect(CELL_OPACITY).toBeGreaterThanOrEqual(0.4);
  expect(CELL_OPACITY).toBeLessThanOrEqual(0.5);
});

test("minimum zoom fills both tall phones and wide desktops with available geography", () => {
  const [west, south, east, north] = BASEMAP_BOUNDS;
  const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
  for (const [width, height] of [
    [343, 480],
    [1100, 540],
    [768, 620],
  ]) {
    const zoom = minimumMapZoom(width, height);
    const pixels = 512 * 2 ** zoom;
    expect((pixels * (east - west)) / 360 + 1e-6).toBeGreaterThanOrEqual(width);
    expect(pixels * (y(north) - y(south)) + 1e-6).toBeGreaterThanOrEqual(height);
    expect(zoom).toBeLessThan(MAX_ZOOM);
  }
  expect(minimumMapZoom(0, 0)).toBeGreaterThanOrEqual(0);
});

test.each(["roads", "water", "parks"])("%s uses the existing GeoJSON schema and stays under 3 MB", (name) => {
  const text = readFileSync(new URL(`../public/map/${name}.geojson`, import.meta.url), "utf8");
  expect(Buffer.byteLength(text)).toBeLessThan(3_000_000);
  const data = JSON.parse(text) as {
    type: string;
    features: { properties: Record<string, unknown>; geometry: { coordinates: unknown } }[];
  };
  expect(data.type).toBe("FeatureCollection");
  expect(data.features.length).toBeGreaterThan(0);
  for (const feature of data.features) expect(Object.keys(feature.properties)).toEqual(["type"]);
});
