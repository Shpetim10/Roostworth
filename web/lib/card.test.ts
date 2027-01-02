import { expect, test } from "vitest";

import { describeBreakEven, describeDate, describeDifference, describePayback } from "./card";
import { profitGap } from "./finance";

test("the difference is told from the side that earns more", () => {
  expect(describeDifference({ low: 500, likely: 2000, high: 4000 })).toEqual({
    text: "Airbnb leaves €2,000 more a year",
    range: "€500 to €4,000 more",
  });
  expect(describeDifference({ low: -4000, likely: -2000, high: -500 })).toEqual({
    text: "A tenant leaves €2,000 more a year",
    range: "€500 to €4,000 more",
  });
  expect(describeDifference({ low: -1659, likely: 159.15, high: 2081 })).toEqual({
    text: "Airbnb leaves €159 more a year",
    range: "from €1,659 less to €2,081 more",
  });
  expect(describeDifference({ low: -2081, likely: -159.15, high: 1659 })?.range).toBe(
    "from €1,659 less to €2,081 more",
  );
});

test("a difference of less than half a euro is none", () => {
  for (const value of [0, 0.4, -0.4])
    expect(describeDifference(value)).toEqual({ text: "Airbnb and a tenant leave the same yearly profit" });
  expect(describeDifference(null)).toBeNull();
});

test("break-even nights, up to every night", () => {
  expect(describeBreakEven(0.6413)).toEqual({
    text: "Airbnb wins above 64.1% of nights booked, about 234 a year",
    range: undefined,
  });
  expect(describeBreakEven(0.999)?.text).toBe("Airbnb wins above 99.9% of nights booked, about 365 a year");
  expect(describeBreakEven(1)).toEqual({
    text: "Airbnb does not earn more than a tenant even with every night booked",
  });
  expect(describeBreakEven({ low: 0.5, likely: 0.6, high: 0.7 })?.range).toBe("50.0% to 70.0%");
  expect(describeBreakEven({ low: 0.8, likely: 0.95, high: 1.1 })?.range).toBe(
    "from 80.0% to every night or more",
  );
  expect(describeBreakEven(null)).toBeNull();
});

test("payback with an end, without one, and never", () => {
  expect(describePayback(21.76)).toEqual({ text: "21.8 years" });
  expect(describePayback({ low: 15.8, likely: 21.2, high: 31.1 })).toEqual({
    text: "21.2 years",
    range: "15.8 to 31.1 years",
  });
  expect(describePayback({ low: 15.8, likely: 21.2, high: null })?.range).toBe("from 15.8 years to never");
  expect(describePayback({ low: 90, likely: null, high: null })).toEqual({
    text: "never, without a profit",
    range: "from 90.0 years to never",
  });
  expect(describePayback(null)).toEqual({ text: "never, without a profit" });
});

test("beyond 100 years the exact number says nothing", () => {
  expect(describePayback(100)).toEqual({ text: "100.0 years" });
  expect(describePayback({ low: 44.2, likely: 9717, high: 20_000 })).toEqual({
    text: "more than 100 years",
    range: "44.2 to more than 100 years",
  });
  expect(describePayback({ low: 120, likely: 300, high: null })).toEqual({ text: "more than 100 years" });
});

test("the gap is a share of the better profit", () => {
  expect(profitGap(4500, 5000)).toBe(0.1);
  expect(profitGap(5000, 4500)).toBe(0.1);
  expect(profitGap(1000, -1000)).toBe(2);
  for (const [airbnb, tenant] of [
    [0, -10],
    [-5, -5],
    [null, 100],
    [100, NaN],
  ])
    expect(profitGap(airbnb, tenant)).toBeNull();
});

test("a date in words", () => {
  expect(describeDate("2026-11-30")).toBe("30 November 2026");
  expect(describeDate("2027-01-02")).toBe("2 January 2027");
});
