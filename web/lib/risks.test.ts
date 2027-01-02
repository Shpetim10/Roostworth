import { expect, test } from "vitest";

import { type Facts, findRisks, RISK_LIMITS } from "./risks";

/** A flat without any warning: Airbnb earns 1,000 euros more and pays the flat back in 20 years. */
const GOOD: Facts = {
  airbnbProfit: 6000,
  tenantProfit: 5000,
  purchasePrice: 120_000,
  nights: 0.5,
  breakEvenNights: 0.45,
  area: {
    distance_zone: "edge",
    evidence: 10,
    uncertain: false,
    typical_error: 0.2,
    typical_error_city: 0.2,
  },
};
const names = (changes: Partial<Facts>) => findRisks({ ...GOOD, ...changes }).map(({ name }) => name);
const texts = (changes: Partial<Facts>) => findRisks({ ...GOOD, ...changes }).map(({ text }) => text);

test("the limits are those of docs/decisions.md", () => {
  expect(RISK_LIMITS).toEqual({ payback: 30, gap: 0.1, shown: 3 });
  expect(names({})).toEqual([]);
});

test("payback: 30 years are fine, more are not", () => {
  expect(names({ purchasePrice: 6000 * 30 })).toEqual([]);
  expect(texts({ purchasePrice: 6000 * 30.1 })).toEqual([
    "Even the better option, Airbnb, needs 30.1 years to pay back the purchase price.",
  ]);
});

test("payback looks at the better option, and at Airbnb alone without a rent", () => {
  const tenantWins = { airbnbProfit: 2000, tenantProfit: 5000, breakEvenNights: null };
  // 75 years with Airbnb, 30 with a tenant.
  expect(names({ ...tenantWins, purchasePrice: 150_000 })).toEqual([]);
  expect(texts({ ...tenantWins, purchasePrice: 200_000 })).toEqual([
    "Even the better option, a tenant, needs 40.0 years to pay back the purchase price.",
  ]);
  expect(texts({ ...tenantWins, tenantProfit: null, airbnbProfit: 20, purchasePrice: 150_000 })).toEqual([
    "Airbnb needs more than 100 years to pay back the purchase price.",
  ]);
  expect(texts({ ...tenantWins, tenantProfit: null, purchasePrice: 150_000 })).toEqual([
    "Airbnb needs 75.0 years to pay back the purchase price.",
  ]);
});

test("payback: without a profit the flat is never paid back", () => {
  const loss = { airbnbProfit: -200, breakEvenNights: null };
  expect(texts({ ...loss, tenantProfit: -900 })).toEqual([
    "Neither Airbnb nor a tenant makes a profit, so the purchase price is never paid back: at best the result is -€200 a year.",
  ]);
  expect(texts({ ...loss, tenantProfit: null })).toEqual([
    "Airbnb makes no profit, so the purchase price is never paid back: at best the result is -€200 a year.",
  ]);
  expect(names({ ...loss, airbnbProfit: 0, tenantProfit: null })).toEqual(["payback"]);
});

test.each([
  ["Airbnb", { airbnbProfit: 5000, tenantProfit: 4500 }, { airbnbProfit: 5000, tenantProfit: 4501 }],
  ["a tenant", { airbnbProfit: 4500, tenantProfit: 5000 }, { airbnbProfit: 4501, tenantProfit: 5000 }],
])("too close: 10%% of the better profit is fine, less is not (%s is better)", (_, fine, tooClose) => {
  expect(names(fine)).toEqual([]);
  expect(texts(tooClose)).toEqual([
    "Too close to call: the yearly profits of Airbnb and a tenant are only 10.0% apart.",
  ]);
});

test("too close: nothing to take 10% of without a profit, and nothing to compare without a rent", () => {
  const close = { purchasePrice: null, breakEvenNights: null };
  expect(names({ ...close, airbnbProfit: 0, tenantProfit: -10 })).toEqual([]);
  expect(names({ ...close, airbnbProfit: -100, tenantProfit: -101 })).toEqual([]);
  expect(names({ ...close, tenantProfit: null })).toEqual([]);
});

test("nights: exactly the break-even nights are fine, fewer are not", () => {
  const facts = { airbnbProfit: 3000, tenantProfit: 5000 };
  expect(names({ ...facts, nights: 0.64, breakEvenNights: 0.64 })).toEqual([]);
  expect(texts({ ...facts, nights: 0.352, breakEvenNights: 0.641 })).toEqual([
    "We predict 35.2% of nights booked, but Airbnb needs 64.1% to match a tenant.",
  ]);
  expect(texts({ ...facts, nights: 0.352, breakEvenNights: 1 })).toEqual([
    "We predict 35.2% of nights booked, but Airbnb needs 100.0% to match a tenant.",
  ]);
  expect(texts({ ...facts, nights: 0.352, breakEvenNights: 1.01 })).toEqual([
    "We predict 35.2% of nights booked, but Airbnb would not match a tenant even with every night booked.",
  ]);
});

test("a small gap is named once, not as too few nights as well", () => {
  expect(names({ airbnbProfit: 4800, tenantProfit: 5000, nights: 0.5, breakEvenNights: 0.51 })).toEqual([
    "close",
  ]);
});

// The service sets `uncertain` below 10 flats. tests/test_predict.py checks that limit at 9 and 10.
test("few flats: the service decides what is few", () => {
  const near = (evidence: number, uncertain: boolean) =>
    texts({ area: { ...GOOD.area, evidence, uncertain } });
  expect(near(10, false)).toEqual([]);
  expect(near(9, true)).toEqual(["Only 9 real flats are within 1 km, so the model is guessing more."]);
  expect(near(0, true)).toEqual(["No real flat is within 1 km, so the model is guessing more."]);
  expect(near(1, true)).toEqual(["Only 1 real flat is within 1 km, so the model is guessing more."]);
});

test("larger error: the error of the whole city is fine, more is not", () => {
  const error = (typical_error: number) => texts({ area: { ...GOOD.area, typical_error } });
  expect(error(0.2)).toEqual([]);
  expect(error(0.245)).toEqual([
    "Our price predictions are 24.5% off on average in the edge zone, against 20.0% in all of Tirana.",
  ]);
});

test("at most three, money first", () => {
  const area = { ...GOOD.area, evidence: 3, uncertain: true, typical_error: 0.3 };
  const facts = { airbnbProfit: 2000, tenantProfit: 3000, nights: 0.3, breakEvenNights: 0.4, area };
  expect(names(facts)).toEqual(["payback", "nights", "few flats"]);
  expect(names({ ...facts, tenantProfit: 2100 })).toEqual(["payback", "close", "few flats"]);
  expect(names({ ...facts, purchasePrice: 60_000 })).toEqual(["nights", "few flats", "larger error"]);
});

test("without money only the warnings about the data are left", () => {
  const area = { ...GOOD.area, evidence: 3, uncertain: true, typical_error: 0.3 };
  const nothing = {
    airbnbProfit: null,
    tenantProfit: null,
    purchasePrice: null,
    breakEvenNights: null,
    area,
  };
  expect(names(nothing)).toEqual(["few flats", "larger error"]);
  // A purchase price alone pays nothing back.
  expect(names({ ...nothing, purchasePrice: 120_000, tenantProfit: 1000 })).toEqual([
    "few flats",
    "larger error",
  ]);
});
