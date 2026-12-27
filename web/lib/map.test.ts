import { readFileSync } from "node:fs";
import { cellToLatLng, isValidCell } from "h3-js";
import { expect, test } from "vitest";

import type { components } from "./api-types";
import { bands, dots, DRAWN_MAP, hexagons } from "./map";

const example: components["schemas"]["GridAnswer"] = JSON.parse(
  readFileSync(new URL("../../api/examples/predict-grid.json", import.meta.url), "utf8"),
);
const [west, south, east, north] = DRAWN_MAP;

test("the drawn map has the limits of a pin", () => {
  expect(DRAWN_MAP).toEqual([19.773, 41.29, 19.861, 41.354]);
});

test("bands are five groups of equal size, from low to high, in the order of the input", () => {
  expect(bands([50, 10, 40, 20, 30])).toEqual([4, 0, 3, 1, 2]);
  const sizes = [0, 0, 0, 0, 0];
  for (const band of bands(Array.from({ length: 67 }, (_, index) => index * 100))) sizes[band] += 1;
  expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
});

test("equal values share a band, and few or no values are no problem", () => {
  expect(bands([7, 7, 7, 7, 7, 7])).toEqual([0, 0, 0, 0, 0, 0]);
  // The nines reach from the fourth group into the fifth, and share the lower one.
  expect(bands([5, 5, 5, 5, 9, 9])).toEqual([0, 0, 0, 0, 3, 3]);
  expect(bands([5])).toEqual([0]);
  expect(bands([])).toEqual([]);
});

test("every cell of the answer becomes a closed hexagon around its own centre, longitude first", () => {
  const { features } = hexagons(example.cells);
  expect(features).toHaveLength(example.cells.length);
  features.forEach(({ geometry }, index) => {
    const { cell } = example.cells[index];
    expect(isValidCell(cell)).toBe(true);
    const [ring] = geometry.coordinates;
    expect(ring).toHaveLength(7);
    expect(ring[0]).toEqual(ring[6]);
    const [lat, lng] = cellToLatLng(cell);
    expect(ring.slice(1).reduce((sum, point) => sum + point[0], 0) / 6).toBeCloseTo(lng, 3);
    expect(ring.slice(1).reduce((sum, point) => sum + point[1], 0) / 6).toBeCloseTo(lat, 3);
  });
});

test("a cell with a higher income never has a lower band", () => {
  const { features } = hexagons(example.cells);
  const pairs = example.cells
    .map((cell, index) => ({ income: cell.income.likely, band: features[index].properties.band }))
    .sort((a, b) => a.income - b.income);
  expect(pairs.map((pair) => pair.band)).toEqual(pairs.map((pair) => pair.band).sort());
  expect(new Set(pairs.map((pair) => pair.band)).size).toBe(5);
});

test("dots are the rounded positions of the answer, longitude first", () => {
  const { features } = dots(example.flats);
  expect(features).toHaveLength(example.flats.length);
  expect(features[0].geometry.coordinates).toEqual([example.flats[0].lng, example.flats[0].lat]);
  for (const { geometry } of features) {
    const [lng, lat] = geometry.coordinates;
    expect(lng >= west && lng <= east && lat >= south && lat <= north).toBe(true);
  }
});
