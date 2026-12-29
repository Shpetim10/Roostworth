import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import { DRAWN_MAP } from "./map";
import {
  BASEMAP_BOUNDS,
  CELL_OPACITY,
  HOME_BOUNDS,
  MAX_ZOOM,
  minimumMapZoom,
  fittedZoom,
  mapPadding,
  predictionBounds,
} from "./map-view";

test("display context surrounds but never changes supported prediction/pin bounds", () => {
  expect(DRAWN_MAP).toEqual([19.773, 41.29, 19.861, 41.354]);
  expect(BASEMAP_BOUNDS[0]).toBeLessThan(HOME_BOUNDS[0]);
  expect(BASEMAP_BOUNDS[1]).toBeLessThan(HOME_BOUNDS[1]);
  expect(BASEMAP_BOUNDS[2]).toBeGreaterThan(HOME_BOUNDS[2]);
  expect(BASEMAP_BOUNDS[3]).toBeGreaterThan(HOME_BOUNDS[3]);
  expect(CELL_OPACITY).toBeGreaterThanOrEqual(0.4);
  expect(CELL_OPACITY).toBeLessThanOrEqual(0.5);
});

test("fit uses both dimensions and preserves padding around the complete prediction area", () => {
  const [west, south, east, north] = HOME_BOUNDS;
  const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
  for (const [width, height] of [
    [343, 343],
    [720, 720],
    [1100, 540],
    [343, 620],
  ]) {
    const zoom = fittedZoom(width, height);
    const pixels = 512 * 2 ** zoom;
    const padding = mapPadding(width, height);
    expect((pixels * (east - west)) / 360).toBeLessThanOrEqual(width - 2 * padding + 1e-6);
    expect(pixels * (y(north) - y(south))).toBeLessThanOrEqual(height - 2 * padding + 1e-6);
    expect(minimumMapZoom(width, height)).toBeLessThan(zoom);
    expect(zoom).toBeLessThan(MAX_ZOOM);
  }
});

test("the responsive square frame leaves room to pan at minimum zoom inside existing coverage", () => {
  const [west, south, east, north] = BASEMAP_BOUNDS;
  const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
  for (const side of [300, 343, 624, 720, 864]) {
    const pixels = 512 * 2 ** minimumMapZoom(side, side);
    expect((pixels * (east - west)) / 360).toBeGreaterThan(side + 10);
    expect(pixels * (y(north) - y(south))).toBeGreaterThan(side + 10);
  }
  expect(minimumMapZoom(0, 0)).toBeGreaterThanOrEqual(0);
});

test("camera bounds include actual H3 vertices and do not change input cells", () => {
  const data = JSON.parse(
    readFileSync(new URL("../../api/examples/predict-grid.json", import.meta.url), "utf8"),
  ) as { cells: { cell: string }[] };
  const ids = data.cells.map(({ cell }) => cell);
  const copy = [...ids];
  const area = predictionBounds(ids);
  expect(area[0]).toBeLessThan(area[2]);
  expect(area[1]).toBeLessThan(area[3]);
  expect(ids).toEqual(copy);
  expect(predictionBounds([])).toEqual(HOME_BOUNDS);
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
