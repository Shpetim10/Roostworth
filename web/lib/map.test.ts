import { readFileSync } from "node:fs";
import { cellToLatLng, isValidCell } from "h3-js";
import { expect, test } from "vitest";

import type { components } from "./api-types";
import {
  around,
  dots,
  DRAWN_MAP,
  groups,
  hexagons,
  type LayerName,
  LAYERS,
  layersOf,
  legend,
  numberedPlaces,
} from "./map";

const example: components["schemas"]["GridAnswer"] = JSON.parse(
  readFileSync(new URL("../../api/examples/predict-grid.json", import.meta.url), "utf8"),
);
const [west, south, east, north] = DRAWN_MAP;

test("the drawn map has the limits of a pin", () => {
  expect(DRAWN_MAP).toEqual([19.773, 41.29, 19.861, 41.354]);
});

const coloursOf = (values: number[], step: number) => values.map(groups(values, step).colourOf);

test("five groups of about equal size at rounded limits, from low to high, in the order of the input", () => {
  expect(coloursOf([50, 10, 40, 20, 30], 1)).toEqual([4, 0, 3, 1, 2]);
  const values = Array.from({ length: 67 }, (_, index) => 3000 + index * 97);
  const sizes = [0, 0, 0, 0, 0];
  for (const colour of coloursOf(values, 100)) sizes[colour] += 1;
  expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(3);
  for (const { from, below } of groups(values, 100).legend)
    for (const limit of [from, below]) if (limit !== null) expect(limit % 100).toBe(0);
});

test("equal values share a colour, and few or no values are no problem", () => {
  expect(coloursOf([7, 7, 7, 7, 7, 7], 1)).toEqual([2, 2, 2, 2, 2, 2]);
  expect(coloursOf([5, 5, 5, 5, 9, 9], 1)).toEqual([0, 0, 0, 0, 4, 4]);
  expect(coloursOf([5], 1)).toEqual([2]);
  expect(groups([], 1).legend).toEqual([]);
});

test("a group that rounding leaves empty is missing in the legend", () => {
  const values = [...Array.from({ length: 40 }, () => 30), 31, 32, 33, 34, 35, 36];
  const { colourOf, legend: entries } = groups(values, 1);
  const used = new Set(values.map(colourOf));
  expect(entries.map((entry) => entry.colour).sort()).toEqual([...used].sort());
  expect(entries.length).toBeLessThan(5);
});

test.each(["income", "rate", "nights", "rent"] as const)(
  "every %s value lies inside the limits of its colour",
  (name) => {
    const values = example.cells.map((cell) => LAYERS[name].value(cell)!);
    const { colourOf, legend: entries } = groups(values, LAYERS[name].step);
    expect(entries.map((entry) => entry.colour)).toEqual([0, 1, 2, 3, 4]);
    for (const value of values) {
      const { about, from, below } = entries.find((entry) => entry.colour === colourOf(value))!;
      if (about !== null) expect(Math.abs(value - about)).toBeLessThanOrEqual(LAYERS[name].step / 2);
      else {
        expect(value).toBeGreaterThanOrEqual(from ?? -Infinity);
        expect(value).toBeLessThan(below ?? Infinity);
      }
    }
  },
);

test("the legend reads in the unit of its layer", () => {
  const texts = (name: LayerName) => legend(example.cells, name).map((entry) => entry.text);
  expect(texts("income")[0]).toMatch(/^under €\d,\d00$/);
  expect(texts("income")[1]).toMatch(/^€\d,\d00 to €\d,\d00$/);
  expect(texts("nights")[4]).toMatch(/^\d\d% or more$/);
  // Rent has one value per group of zones, so each value is named.
  expect(texts("rent")).toEqual(["about €500", "about €630", "about €750", "about €820", "about €920"]);
});

test("uncertain cells are hatched where a model predicted, not for the rent", () => {
  const hatched = (name: LayerName) =>
    hexagons(example.cells, name).features.map((feature) => feature.properties.hatched);
  const uncertain = example.cells.map((cell) => cell.uncertain);
  expect(uncertain).toContain(true);
  expect(uncertain).toContain(false);
  for (const name of ["income", "rate", "nights"] as const) expect(hatched(name)).toEqual(uncertain);
  expect(hatched("rent")).not.toContain(true);
});

test("the rent layer is missing while no cell has a rent", () => {
  expect(layersOf(example.cells)).toEqual(["income", "rate", "nights", "rent"]);
  const without = example.cells.map((cell) => ({ ...cell, typical_rent: null }));
  expect(layersOf(without)).toEqual(["income", "rate", "nights"]);
  const [first, ...others] = example.cells;
  const partly = [{ ...first, typical_rent: null }, ...others];
  expect(layersOf(partly)).toContain("rent");
  expect(hexagons(partly, "rent").features[0].properties.colour).toBeNull();
});

test("every cell of the answer becomes a closed hexagon around its own centre, longitude first", () => {
  const { features } = hexagons(example.cells, "income");
  expect(features).toHaveLength(example.cells.length);
  expect(features.map((feature) => feature.properties.cell)).toEqual(example.cells.map((cell) => cell.cell));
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

test("a cell with a higher income never has a lower colour", () => {
  const { features } = hexagons(example.cells, "income");
  const pairs = example.cells
    .map((cell, index) => ({ income: cell.income.likely, colour: features[index].properties.colour! }))
    .sort((a, b) => a.income - b.income);
  expect(pairs.map((pair) => pair.colour)).toEqual(pairs.map((pair) => pair.colour).sort());
  expect(new Set(pairs.map((pair) => pair.colour)).size).toBe(5);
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

test("flats at the same rounded position share one marker with all their numbers", () => {
  const here = { lat: 41.32, lng: 19.81 };
  const there = { lat: 41.33, lng: 19.82 };
  expect(numberedPlaces([here, there, here])).toEqual([
    { ...here, numbers: [1, 3] },
    { ...there, numbers: [2] },
  ]);
  expect(around([there, here])).toEqual([19.81, 41.32, 19.82, 41.33]);
});
