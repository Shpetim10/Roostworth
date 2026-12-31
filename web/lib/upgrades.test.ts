import { expect, test } from "vitest";

import { gainPerEuro } from "./finance";
import { canBuy, rankUpgrades } from "./upgrades";

const upgrades = [
  { amenity: "crib" as const, rate_gain: 1, income_gain: 100 },
  { amenity: "dishwasher" as const, rate_gain: 3, income_gain: 600 },
  { amenity: "gym" as const, rate_gain: 5, income_gain: 900 },
  { amenity: "pets_allowed" as const, rate_gain: 2, income_gain: -90 },
  { amenity: "iron" as const, rate_gain: 0, income_gain: 0 },
  { amenity: "tv" as const, rate_gain: 0, income_gain: 0.4 },
];
const order = (costs = {}) => rankUpgrades(upgrades, costs).map(({ amenity }) => amenity);

test("only gains above zero are shown, the largest first", () => {
  expect(order()).toEqual(["gym", "dishwasher", "crib"]);
});

test("costs sort by gain per euro, before those without a cost", () => {
  // 5 euros a year for each euro, against 1.2 and 0.09.
  expect(order({ crib: 20, dishwasher: 500, gym: 10_000 })).toEqual(["crib", "dishwasher", "gym"]);
  expect(order({ dishwasher: 6000 })).toEqual(["dishwasher", "gym", "crib"]);
  expect(order({ dishwasher: 500, crib: 0 })).toEqual(["crib", "dishwasher", "gym"]);
  expect(order({ dishwasher: null })).toEqual(["gym", "dishwasher", "crib"]);
});

test("parts of the building and rules are not for sale", () => {
  for (const name of ["dishwasher", "coffee_maker", "crib"] as const) expect(canBuy(name)).toBe(true);
  for (const name of ["elevator", "pool", "pets_allowed"] as const) expect(canBuy(name)).toBe(false);
});

test("gain per euro needs a cost above zero", () => {
  expect(gainPerEuro(600, 500)).toBeCloseTo(1.2, 12);
  expect(gainPerEuro(-90, 30)).toBe(-3);
  for (const cost of [null, undefined, 0, -5, Number.NaN]) expect(gainPerEuro(600, cost)).toBeNull();
  expect(gainPerEuro(null, 500)).toBeNull();
});
