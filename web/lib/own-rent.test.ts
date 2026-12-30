import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

import { ownRentAnalysis } from "./finance";
import { ordinaryRentAreas } from "./own-rent";
import type { RentAnswer } from "./rent-estimate";

const reference = { low: 720, likely: 900, high: 1080 };
const example: RentAnswer = JSON.parse(
  readFileSync(new URL("../../api/examples/rent-estimate.json", import.meta.url), "utf8"),
);

test("Task 58: 1050 versus 900 is high but possible and cancels after 1.7 extra months", () => {
  expect(ownRentAnalysis(1050, reference)).toEqual({
    category: "high_but_possible",
    yearlyDifference: null,
    extraEmptyMonths: expect.closeTo(1.7142857142857142, 12),
  });
});

test.each([
  [809.99, "below_estimate"],
  [810, "within_estimate"],
  [900, "within_estimate"],
  [990, "within_estimate"],
  [990.01, "high_but_possible"],
  [1080, "high_but_possible"],
  [1080.01, "above_range"],
] as const)("%s observes the inclusive comparison boundaries (%s)", (rent, category) => {
  expect(ownRentAnalysis(rent, reference)?.category).toBe(category);
});

test("a narrow high bound takes precedence; any higher asking rent can have an empty-month threshold", () => {
  expect(ownRentAnalysis(950, reference)?.extraEmptyMonths).toBeCloseTo(0.631578947368421, 12);
  expect(ownRentAnalysis(950, { low: 800, likely: 900, high: 940 })?.category).toBe("above_range");
  expect(ownRentAnalysis(900, reference)?.extraEmptyMonths).toBeNull();
});

test("yearly gap is the asking-rent gap for twelve occupied months; zero is a valid entered rent", () => {
  expect(ownRentAnalysis(700, reference)?.yearlyDifference).toBe(2400);
  expect(ownRentAnalysis(0, reference)).toEqual({
    category: "below_estimate",
    yearlyDifference: 10800,
    extraEmptyMonths: null,
  });
});

test.each([null, undefined, -1, NaN, Infinity, -Infinity])(
  "invalid/missing rent %s cannot produce a verdict",
  (rent) => {
    expect(ownRentAnalysis(rent, reference)).toBeNull();
  },
);

test("missing, unordered, zero and nonfinite references cannot produce a verdict", () => {
  for (const value of [
    null,
    undefined,
    { low: 0, likely: 0, high: 0 },
    { low: 950, likely: 900, high: 1080 },
    { low: 720, likely: 900, high: Infinity },
  ])
    expect(ownRentAnalysis(1050, value)).toBeNull();
});

test("overflowed derived amounts remain unavailable rather than Infinity or NaN", () => {
  expect(ownRentAnalysis(0, { low: 1, likely: 1e308, high: 1e308 })?.yearlyDifference).toBeNull();
  expect(
    ownRentAnalysis(Number.MAX_VALUE, { low: 0, likely: Number.MIN_VALUE, high: 1 })?.extraEmptyMonths,
  ).toBeNull();
});

test("ordinary areas come only from returned clusters in line with the price, not merely inside their range", () => {
  for (const item of example.other_clusters) {
    const result = ordinaryRentAreas(item.rent.likely, [item]);
    expect(result).toEqual([...new Set(item.zones)]);
    expect(ordinaryRentAreas(item.rent.high * 1.01, [item])).toEqual([]);
    expect(
      ordinaryRentAreas(item.rent.likely * 1.11, [
        { ...item, rent: { ...item.rent, high: item.rent.likely * 1.2 } },
      ]),
    ).toEqual([]);
    expect(ordinaryRentAreas(item.rent.likely, [item, item])).toEqual(result);
  }
  expect(ordinaryRentAreas(1050, [])).toEqual([]);
});
