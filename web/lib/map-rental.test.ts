import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import { hexagons, layersOf, legend } from "./map";
import { compactLegend, mapRental, rentalColour, rentalWinner, RENTAL_LEGEND } from "./map-rental";
import type { Grid } from "./prediction";

const grid: Grid = JSON.parse(
  readFileSync(new URL("../../api/examples/predict-grid.json", import.meta.url), "utf8"),
);
const cell = { ...grid.cells[0], income: { low: 8000, likely: 8760, high: 9500 }, typical_rent: 600 };
const money = { yearlyCosts: 2500, ownerCosts: 300 };

test("compares annual net profits using calibrated income, existing tax/vacancy and costs", () => {
  const result = mapRental(cell, money);
  expect(result.airbnb).toEqual({ low: 4300, likely: 4946, high: 5575 });
  expect(result.tenant).toBe(5514);
  expect(result.difference).toEqual({ low: -1214, likely: -568, high: 61 });
  expect(rentalWinner(result.difference!.likely)).toContain("Long-term");
});

test("owner costs and yearly costs update the result, including ties, defaults and zero", () => {
  expect(mapRental(cell, { ...money, ownerCosts: 868 }).difference?.likely).toBe(0);
  expect(rentalWinner(mapRental(cell, { ...money, ownerCosts: 868 }).difference!.likely)).toBe(
    "Approximately equal",
  );
  expect(mapRental(cell, { ...money, ownerCosts: 1000 }).difference?.likely).toBe(132);
  expect(rentalWinner(132)).toContain("Airbnb");
  expect(mapRental(cell, { ...money, ownerCosts: null })).toEqual(mapRental(cell, money));
  expect(mapRental(cell, { yearlyCosts: 0, ownerCosts: 0 }).difference?.likely).toBe(1632);
});

test("negative profits are retained and the smaller loss wins", () => {
  const result = mapRental(cell, { yearlyCosts: 20000, ownerCosts: 15000 });
  expect(result.airbnb?.likely).toBe(-12554);
  expect(result.tenant).toBe(-9186);
  expect(result.difference?.likely).toBe(-3368);
  expect(rentalWinner(result.difference!.likely)).toContain("Long-term");
});

test("missing costs never silently mean zero; a missing reference never becomes a rent", () => {
  expect(mapRental(cell).airbnb).toBeNull();
  expect(mapRental(cell).difference).toBeNull();
  expect(mapRental({ ...cell, typical_rent: null }, money).tenant).toBeNull();
  expect(mapRental({ ...cell, typical_rent: null }, money).difference).toBeNull();
  expect(mapRental({ ...cell, typical_rent: 0 }, money).difference?.likely).toBe(5246);
  for (const value of [-1, NaN, Infinity])
    expect(mapRental(cell, { ...money, yearlyCosts: value }).difference).toBeNull();
});

test.each([
  [-3000.01, 0],
  [-3000, 1],
  [-1000.01, 1],
  [-1000, 2],
  [-100.01, 2],
  [-100, 3],
  [0, 3],
  [100, 3],
  [100.01, 4],
  [999.99, 4],
  [1000, 5],
  [2999.99, 5],
  [3000, 6],
] as const)("difference %s uses category %s with an inclusive neutral band", (value, expected) => {
  expect(rentalColour(value)).toBe(expected);
});

test.each([null, NaN, Infinity, -Infinity])("invalid difference %s has no colour or winner", (value) => {
  expect(rentalColour(value)).toBeNull();
  expect(rentalWinner(value)).toBe("Comparison unavailable");
});

test("comparison availability follows actual reference data, including partial missing values", () => {
  expect(layersOf(grid.cells, money)).toContain("comparison");
  const missing = grid.cells.map((item) => ({ ...item, typical_rent: null }));
  expect(layersOf(missing, money)).not.toContain("comparison");
  const partly = [{ ...grid.cells[0], typical_rent: null }, ...grid.cells.slice(1)];
  expect(layersOf(partly, money)).toContain("comparison");
  expect(hexagons(partly, "comparison", money).features[0].properties.colour).toBeNull();
});

test("all layers keep the exact H3 geometry, cell IDs and uncertainty flags", () => {
  const old = hexagons(grid.cells, "income");
  const result = hexagons(grid.cells, "comparison", money);
  expect(result.features.map(({ geometry }) => geometry)).toEqual(
    old.features.map(({ geometry }) => geometry),
  );
  expect(result.features.map(({ properties }) => properties.cell)).toEqual(
    grid.cells.map(({ cell }) => cell),
  );
  expect(result.features.map(({ properties }) => properties.hatched)).toEqual(
    grid.cells.map(({ uncertain }) => uncertain),
  );
  for (const name of ["income", "rate", "nights", "rent"] as const)
    expect(hexagons(grid.cells, name, money)).toEqual(
      hexagons(grid.cells, name, { yearlyCosts: 9000, ownerCosts: 2000 }),
    );
  grid.cells.forEach((cell, index) => {
    expect(result.features[index].properties.colour).toBe(
      rentalColour(mapRental(cell, money).difference?.likely ?? null),
    );
  });
});

test("seven-step legend and exact requested palette are independent of the data distribution", () => {
  expect(legend([cell], "comparison")).toEqual(RENTAL_LEGEND);
  expect(RENTAL_LEGEND.map(({ colour }) => colour)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  expect([...css.matchAll(/--map-rental-\d: (#[A-Fa-f\d]+);/g)].map((match) => match[1])).toEqual([
    "#93304C",
    "#B9717F",
    "#DDB9BE",
    "#ECE7E3",
    "#E4D2B4",
    "#CFAE7A",
    "#B98A46",
    "#BF5673",
    "#93495F",
    "#653A49",
    "#473840",
    "#6B5537",
    "#927040",
    "#B98A46",
  ]);
});

test("compact legend labels retain exact amounts and original units in the header/accessible label", () => {
  expect(compactLegend("under €5,700")).toBe("<5.7k");
  expect(compactLegend("€5,700 to €6,200")).toBe("5.7k – 6.2k");
  expect(compactLegend("about €820")).toBe("≈820");
  expect(compactLegend("€1,020 or more")).toBe("1,020+");
  expect(compactLegend("20% to 40%")).toBe("20% – 40%");
});
