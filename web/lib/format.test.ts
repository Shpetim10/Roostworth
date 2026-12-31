import { describe, expect, test } from "vitest";

import { count, decimal, euro, percent, range, signedEuro } from "./format";

test("decimal quantities preserve a displayed fraction in both locales", () => {
  expect(decimal(21.765)).toBe("21.8");
  expect(decimal(21.765, "sq", 2)).toBe("21,77");
});

describe("euro", () => {
  test("English", () => {
    expect(euro(5700)).toBe("€5,700");
    expect(euro(5673.15, "en", 2)).toBe("€5,673.15");
    expect(euro(-250)).toBe("-€250");
    expect(euro(-0.2)).toBe("€0");
  });

  test("Albanian", () => {
    expect(euro(5700, "sq")).toBe("5.700\u00a0€");
    expect(euro(5673.15, "sq", 2)).toBe("5.673,15\u00a0€");
    expect(euro(-250, "sq")).toBe("-250\u00a0€");
  });
});

test("count separates thousands", () => {
  expect(count(68183)).toBe("68,183");
  expect(count(68183, "sq")).toBe("68.183");
  expect(count(123)).toBe("123");
});

describe("percent", () => {
  test("takes a share from 0 to 1", () => {
    expect(percent(0.52)).toBe("52%");
    expect(percent(0.641, "en", 1)).toBe("64.1%");
    expect(percent(0.641, "sq", 1)).toBe("64,1%");
  });
});

describe("range", () => {
  test("English and Albanian", () => {
    expect(range(720, 1080, euro)).toBe("€720 to €1,080");
    expect(range(720, 1080, euro, "sq")).toBe("720\u00a0€ – 1.080\u00a0€");
    expect(range(0.4, 0.6, percent)).toBe("40% to 60%");
  });
});

test("a change shows its sign, and none if it rounds to zero", () => {
  expect(signedEuro(4.04)).toBe("+€4.0");
  expect(signedEuro(-3.641)).toBe("-€3.6");
  expect(signedEuro(0.04)).toBe("€0.0");
  expect(signedEuro(-0.04)).toBe("€0.0");
  expect(signedEuro(1234.5, "sq")).toBe("+1.234,5\u00a0€");
});
