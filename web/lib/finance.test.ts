import { describe, expect, expectTypeOf, test } from "vitest";

import cases from "./finance.cases.json";
import {
  airbnbIncome,
  airbnbProfit,
  breakEvenNights,
  compareOwnRent,
  emptyMonths,
  FINANCE_SETTINGS,
  incomeTax,
  paybackYears,
  profitFromIncome,
  profitDifference,
  rentIncome,
  rentProfit,
  returnOnInvestment,
  stress,
} from "./finance";

const RANGE = { low: 47, likely: 55, high: 63 };
const NIGHTS = { low: 0.44, likely: 0.52, high: 0.6 };
const BAD_AMOUNTS = [-1, NaN, Infinity, -Infinity, null, undefined];
const BAD_PRICES = [0, ...BAD_AMOUNTS];

describe("yearly rental profit difference", () => {
  test.each([
    [5000, 3000, 2000],
    [3000, 5000, -2000],
    [0, 0, 0],
    [-100, -200, 100],
  ])("%s minus %s is %s", (airbnb, tenant, expected) => {
    expect(profitDifference(airbnb, tenant)).toBe(expected);
  });
  test("preserves calibrated income bounds and subtracts tenant profit", () => {
    const profit = profitFromIncome({ low: 8300, likely: 10439, high: 12700 }, 3200);
    expect(profitDifference(profit, 5514)).toEqual({ low: -1659, likely: 159.14999999999964, high: 2081 });
  });
  test("missing, non-finite and overflowing inputs remain unavailable", () => {
    for (const input of [null, undefined, NaN, Infinity]) {
      expect(profitDifference(input, 100)).toBeNull();
      expect(profitDifference(100, input)).toBeNull();
    }
    expect(profitDifference(Number.MAX_VALUE, -Number.MAX_VALUE)).toBeNull();
  });
});

describe("the existing worked examples, without changing their expected figures", () => {
  test("settings agree with the fixture", () => {
    expect(FINANCE_SETTINGS).toMatchObject(cases.defaults);
    expect(Object.isFrozen(FINANCE_SETTINGS)).toBe(true);
  });
  test.each(cases.airbnbProfit)(
    "Airbnb profit: $rate / $nights / $costs",
    ({ rate, nights, costs, expected }) => {
      expect(airbnbProfit(rate, nights, costs)).toBeCloseTo(expected, 2);
    },
  );
  test.each(cases.rentProfit)("tenant profit at $monthlyRent per month", ({ monthlyRent, expected }) => {
    expect(rentProfit(monthlyRent)).toBeCloseTo(expected, 2);
  });
  test.each(cases.breakEvenNights)(
    "break-even against $monthlyRent per month",
    ({ monthlyRent, rate, costs, expected }) => {
      expect(breakEvenNights(rentProfit(monthlyRent), costs, rate)).toBeCloseTo(expected, 4);
    },
  );
  test.each(cases.paybackYears)(
    "payback: $purchasePrice / $profit",
    ({ purchasePrice, profit, expected }) => {
      expect(paybackYears(purchasePrice, profit)).toBeCloseTo(expected, 2);
    },
  );
  test.each(cases.emptyMonths)("empty months: $from to $to", ({ from, to, expected }) => {
    expect(emptyMonths(to / from - 1)).toBeCloseTo(expected, 4);
  });
});

test("the required Task 32 example agrees at every step", () => {
  expect(airbnbIncome(40, 0.6)).toBe(8760);
  expect(airbnbProfit(40, 0.6, 2500)).toBe(4946);
  expect(rentIncome(600)).toBe(6840);
  expect(rentProfit(600)).toBe(5514);
  expect(breakEvenNights(5514, 2500, 40)).toBeCloseTo(0.6457695406929895, 14);
  expect(returnOnInvestment(4946, 120000)).toBeCloseTo(0.04121666666666667, 14);
  expect(returnOnInvestment(5514, 120000)).toBeCloseTo(0.04595, 14);
  expect(paybackYears(120000, 4946)).toBeCloseTo(24.26202992317024, 12);
  expect(paybackYears(120000, 5514)).toBeCloseTo(21.76278563656148, 12);
});

test("calculations retain sub-cent precision", () => {
  expect(airbnbIncome(55, 0.52)).toBe(10439);
  expect(airbnbProfit(49.5, 0.416, 3680)).toBeCloseTo(2708.668, 10);
  expect(airbnbProfit(49.5, 0.416, 3680)).not.toBe(2708.67);
});

test("income tax uses the same setting for both rental options and accepts ranges", () => {
  expect(incomeTax(8760)).toBe(1314);
  expect(incomeTax(6840)).toBe(1026);
  expect(incomeTax({ low: 8000, likely: 10439, high: 13000 })).toEqual({
    low: 1200,
    likely: 1565.85,
    high: 1950,
  });
  expect(incomeTax(-1)).toBeNull();
});

test("zero occupancy, zero rent and losses remain meaningful money amounts", () => {
  expect(airbnbIncome(0, 0.5)).toBe(0);
  expect(airbnbIncome(50, 0)).toBe(0);
  expect(airbnbProfit(50, 0, 500)).toBe(-500);
  expect(airbnbProfit(0, 1, 0)).toBe(0);
  expect(rentIncome(0)).toBe(0);
  expect(rentProfit(0)).toBe(-300);
  expect(rentProfit(0, 0)).toBe(0);
  expect(rentProfit(600, null)).toBe(rentProfit(600));
  expect(rentProfit(600, 0)).toBe(5814);
  expect(rentProfit(600, 900)).toBe(4914);
});

test.each(BAD_AMOUNTS)("bad income and cost inputs are refused: %s", (value) => {
  expect(airbnbIncome(value, 0.5)).toBeNull();
  expect(airbnbIncome(50, value)).toBeNull();
  expect(airbnbProfit(50, 0.5, value)).toBeNull();
  expect(rentIncome(value)).toBeNull();
  expect(rentProfit(value)).toBeNull();
  expect(emptyMonths(value)).toBeNull();
});

test("invalid occupancy and explicit invalid owner costs are refused", () => {
  expect(airbnbIncome(50, 1.01)).toBeNull();
  expect(airbnbIncome(50, 1)).toBe(18250);
  for (const ownerCosts of [-1, NaN, Infinity]) expect(rentProfit(600, ownerCosts)).toBeNull();
});

test("break-even preserves thresholds above 100% and handles invalid denominators", () => {
  expect(breakEvenNights(100000, 2500, 40)).toBeGreaterThan(1);
  expect(breakEvenNights(0, 0, 40)).toBe(0);
  expect(breakEvenNights(-300, 300, 40)).toBe(0);
  expect(breakEvenNights(-300, 0, 40)).toBeNull();
  expect(breakEvenNights(null, 2500, 40)).toBeNull();
  for (const rate of BAD_PRICES) expect(breakEvenNights(5000, 2500, rate)).toBeNull();
  for (const costs of BAD_AMOUNTS) expect(breakEvenNights(5000, costs, 40)).toBeNull();
});

test.each(BAD_PRICES)("no ROI or payback without a finite positive purchase price: %s", (price) => {
  expect(returnOnInvestment(1000, price)).toBeNull();
  expect(paybackYears(price, 1000)).toBeNull();
});

test("ROI allows a loss, payback needs a positive profit", () => {
  expect(returnOnInvestment(-500, 100000)).toBe(-0.005);
  expect(returnOnInvestment(0, 100000)).toBe(0);
  for (const profit of BAD_PRICES) expect(paybackYears(100000, profit)).toBeNull();
  expect(returnOnInvestment(null, 100000)).toBeNull();
  expect(returnOnInvestment(NaN, 100000)).toBeNull();
  expect(paybackYears(Number.MIN_VALUE, Number.MAX_VALUE)).toBeNull();
});

describe("ranges reuse the contract shape and account for inverse operations", () => {
  test("calibrated API income bounds can be converted to profit without recomputing predictions", () => {
    expect(profitFromIncome({ low: 8000, likely: 10439, high: 13000 }, 3200)).toEqual({
      low: 3600,
      likely: 5673.15,
      high: 7850,
    });
    expect(profitFromIncome(null, 3200)).toBeNull();
    expect(profitFromIncome(-1, 3200)).toBeNull();
  });
  test("income and profit ranges combine all corners, including cost uncertainty", () => {
    expect(airbnbIncome(RANGE, NIGHTS)).toEqual({
      low: 47 * 0.44 * 365,
      likely: 55 * 0.52 * 365,
      high: 63 * 0.6 * 365,
    });
    expect(airbnbProfit(RANGE, NIGHTS, { low: 3000, likely: 3200, high: 3500 })).toEqual({
      low: 47 * 0.44 * 365 * 0.85 - 3500,
      likely: 55 * 0.52 * 365 * 0.85 - 3200,
      high: 63 * 0.6 * 365 * 0.85 - 3000,
    });
    expect(airbnbProfit(0, NIGHTS, 300)).toEqual({ low: -300, likely: -300, high: -300 });
  });
  test("rent ranges use the same vacancy, tax and owner-cost assumptions", () => {
    expect(rentProfit({ low: 700, likely: 800, high: 900 })).toEqual({
      low: rentProfit(700),
      likely: rentProfit(800),
      high: rentProfit(900),
    });
    expect(rentProfit(800, { low: 0, likely: 300, high: 500 })).toEqual({
      low: rentProfit(800, 500),
      likely: rentProfit(800, 300),
      high: rentProfit(800, 0),
    });
  });
  test("a lower rate gives a higher break-even threshold", () => {
    expect(breakEvenNights({ low: 4000, likely: 5000, high: 6000 }, 2500, RANGE)).toEqual({
      low: breakEvenNights(4000, 2500, 63),
      likely: breakEvenNights(5000, 2500, 55),
      high: breakEvenNights(6000, 2500, 47),
    });
  });
  test("ROI handles signed profits and variable purchase prices", () => {
    expect(
      returnOnInvestment({ low: -100, likely: 100, high: 300 }, { low: 1000, likely: 2000, high: 4000 }),
    ).toEqual({ low: -0.1, likely: 0.05, high: 0.3 });
  });
  test("payback reverses the profit range and retains undefined endpoints as null", () => {
    expect(paybackYears(1000, { low: 100, likely: 200, high: 400 })).toEqual({
      low: 2.5,
      likely: 5,
      high: 10,
    });
    expect(paybackYears(1000, { low: -100, likely: 200, high: 400 })).toEqual({
      low: 2.5,
      likely: 5,
      high: null,
    });
    expect(paybackYears(1000, { low: -300, likely: -200, high: -100 })).toBeNull();
    expect(paybackYears({ low: 900, likely: 1000, high: 1100 }, 100)).toEqual({
      low: 9,
      likely: 10,
      high: 11,
    });
  });
  test("empty-month ranges are ordered and finite", () => {
    expect(emptyMonths({ low: 0, likely: 0.2, high: 1 })).toEqual({ low: 0, likely: 2, high: 6 });
    expect(emptyMonths(Number.MAX_VALUE)).toBe(12);
  });
  test.each([
    { low: 2, likely: 1, high: 3 },
    { low: 1, likely: 3, high: 2 },
    { low: -1, likely: 1, high: 2 },
    { low: 0, likely: NaN, high: 2 },
    { low: 0, likely: 1, high: Infinity },
  ])("bad ranges are rejected as a whole: %j", (range) => {
    expect(airbnbIncome(range, 0.5)).toBeNull();
    expect(rentProfit(range)).toBeNull();
  });
  test("out-of-bounds occupancy ranges are rejected", () => {
    expect(airbnbIncome(50, { low: 0.2, likely: 0.5, high: 1.1 })).toBeNull();
  });
});

describe("own rent categories, from Tasks 32 and 58", () => {
  const reference = { low: 800, likely: 1000, high: 1200 };
  test.each([
    [0, "below_estimate"],
    [899.99, "below_estimate"],
    [900, "within_estimate"],
    [1000, "within_estimate"],
    [1100, "within_estimate"],
    [1100.01, "high_but_possible"],
    [1200, "high_but_possible"],
    [1200.01, "above_range"],
  ] as const)("%s is %s", (rent, category) => expect(compareOwnRent(rent, reference)).toBe(category));
  test("the plan's 1050 vs 900 example is high but possible, with 1.7 empty months", () => {
    expect(compareOwnRent(1050, { low: 720, likely: 900, high: 1080 })).toBe("high_but_possible");
    expect(emptyMonths(1050 / 900 - 1)).toBeCloseTo(1.7142857142857142, 12);
  });
  test("a price above the reference high wins precedence even for a narrow range", () => {
    expect(compareOwnRent(1060, { low: 950, likely: 1000, high: 1050 })).toBe("above_range");
    expect(compareOwnRent(333.96, { low: 250, likely: 303.6, high: 400 })).toBe("within_estimate");
  });
  test("missing, invalid or zero-reference comparisons are undefined", () => {
    for (const value of BAD_AMOUNTS) expect(compareOwnRent(value, reference)).toBeNull();
    expect(compareOwnRent(600, null)).toBeNull();
    expect(compareOwnRent(600, { low: 0, likely: 0, high: 0 })).toBeNull();
    expect(compareOwnRent(600, { low: 700, likely: 600, high: 800 })).toBeNull();
  });
});

describe("stress recomputes finances without changing input or making a request", () => {
  const input = Object.freeze({
    nightlyRate: 55,
    nightsShare: 0.52,
    yearlyCosts: 3200,
    purchasePrice: 180000,
    monthlyRent: 830,
  });
  test("the Appendix B downside scenario", () => {
    const result = stress(input, { nights: -0.2, rate: -0.1, costs: 0.15 });
    expect(result?.nightlyRate).toBeCloseTo(49.5, 12);
    expect(result?.nightsShare).toBeCloseTo(0.416, 12);
    expect(result?.yearlyCosts).toBeCloseTo(3680, 10);
    expect(result?.airbnbProfit).toBeCloseTo(2708.668, 9);
    expect(result?.rentProfit).toBeCloseTo(7742.7, 9);
    expect(result?.profitDifference).toBeCloseTo(-5034.032, 9);
    expect(result?.paybackYears).toBeCloseTo(180000 / 2708.668, 9);
    expect(result?.returnOnInvestment).toBeCloseTo(2708.668 / 180000, 12);
    expect(result?.breakEvenNights).toBeCloseTo((7742.7 + 3680) / (0.85 * 49.5 * 365), 12);
    expect(input.nightlyRate).toBe(55);
  });
  test("zero shifts preserve all baseline results; omitted optional money stays unknown", () => {
    expect(stress(input)?.airbnbProfit).toBe(airbnbProfit(55, 0.52, 3200));
    const result = stress({ nightlyRate: 40, nightsShare: 0.6, yearlyCosts: 2500 });
    expect(result?.airbnbProfit).toBe(4946);
    expect(result?.rentProfit).toBeNull();
    expect(result?.profitDifference).toBeNull();
    expect(result?.breakEvenNights).toBeNull();
    expect(result?.returnOnInvestment).toBeNull();
    expect(result?.paybackYears).toBeNull();
  });
  test("occupancy is capped at one; a complete loss of occupancy has no payback", () => {
    expect(stress(input, { nights: 1 })?.nightsShare).toBe(1);
    expect(stress(input, { nights: -1 })?.nightsShare).toBe(0);
    expect(stress(input, { nights: -1 })?.airbnbProfit).toBe(-3200);
    expect(stress(input, { nights: -1 })?.paybackYears).toBeNull();
    expect(stress(input, { rate: -1, costs: -1 })?.airbnbProfit).toBe(0);
  });
  test("range inputs are stressed, including upper occupancy clipping", () => {
    const range = Object.freeze({ low: 0.4, likely: 0.8, high: 1 });
    const result = stress({ ...input, nightlyRate: RANGE, nightsShare: range }, { nights: 0.5, costs: 0.1 });
    expect(result?.nightsShare).toEqual({ low: 0.4 * 1.5, likely: 1, high: 1 });
    expect(result?.airbnbProfit).toEqual(
      airbnbProfit(RANGE, { low: 0.4 * 1.5, likely: 1, high: 1 }, 3200 * 1.1),
    );
    expect(range).toEqual({ low: 0.4, likely: 0.8, high: 1 });
  });
  test("invalid inputs, nonsensical reductions and nonfinite changes are refused", () => {
    expect(stress({ ...input, nightsShare: 1.1 })).toBeNull();
    expect(stress({ ...input, yearlyCosts: null })).toBeNull();
    for (const changes of [
      { rate: -1.01 },
      { nights: -2 },
      { costs: -2 },
      { rate: Infinity },
      { nights: NaN },
    ]) {
      expect(stress(input, changes)).toBeNull();
    }
  });
});

test("overflow never escapes as Infinity or NaN", () => {
  expect(airbnbIncome(Number.MAX_VALUE, 1)).toBeNull();
  expect(rentProfit(Number.MAX_VALUE)).toBeNull();
  expect(breakEvenNights(Number.MAX_VALUE, Number.MAX_VALUE, 50)).toBeNull();
  expect(breakEvenNights(1, 0, Number.MIN_VALUE)).toBeNull();
  expect(returnOnInvestment(Number.MAX_VALUE, Number.MIN_VALUE)).toBeNull();
  expect(paybackYears(Number.MAX_VALUE, Number.MIN_VALUE)).toBeNull();
  expect(stress({ nightlyRate: Number.MAX_VALUE, nightsShare: 1, yearlyCosts: 0 }, { rate: 1 })).toBeNull();
});

test("scalar calls retain scalar types for callers", () => {
  expectTypeOf(airbnbProfit(40, 0.6, 2500)).toEqualTypeOf<number | null>();
  expectTypeOf(rentProfit(600)).toEqualTypeOf<number | null>();
  expectTypeOf(paybackYears(120000, 4946)).toEqualTypeOf<number | null>();
  expectTypeOf(returnOnInvestment(4946, null)).toEqualTypeOf<number | null>();
});
