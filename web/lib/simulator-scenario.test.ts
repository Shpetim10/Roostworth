import { describe, expect, test } from "vitest";

import { simulatorScenario, type FinanceResult, type PaybackResult, type StressChanges } from "./finance";

function likely(result: FinanceResult | PaybackResult): number {
  const value = typeof result === "number" ? result : result?.likely;
  if (value == null) throw new Error("Expected a finite likely result");
  return value;
}

const zero: StressChanges = { rate: 0, nights: 0, costs: 0 };
const preset: StressChanges = { rate: -0.1, nights: -0.2, costs: 0.15 };
const input = Object.freeze({
  nightlyRate: Object.freeze({ low: 35, likely: 40, high: 45 }),
  nightsShare: Object.freeze({ low: 0.5, likely: 0.6, high: 0.7 }),
  // Deliberately calibrated independently of marginal price/booking endpoints.
  income: Object.freeze({ low: 7000, likely: 8760, high: 10000 }),
  yearlyCosts: 2500,
  purchasePrice: 120000,
  monthlyRent: 600,
  ownerCosts: null,
});

describe("Simulator scenarios", () => {
  test("the preset matches the required EUR 2486.12 example without mutating inputs", () => {
    const before = structuredClone(input);
    const scenario = simulatorScenario(input, preset);
    expect(scenario.active).toBe(true);
    expect(scenario.nightlyRate).toEqual({ low: 31.5, likely: 36, high: 40.5 });
    expect(scenario.nightsShare).toMatchObject({ low: 0.4, likely: 0.48 });
    if (typeof scenario.nightsShare !== "object" || !scenario.nightsShare) throw new Error("Expected bounds");
    expect(scenario.nightsShare.high).toBeCloseTo(0.56, 12);
    expect(scenario.yearlyCosts).toBe(2875);
    expect(likely(scenario.income)).toBeCloseTo(6307.2, 8);
    expect(likely(scenario.airbnbProfit)).toBeCloseTo(2486.12, 8);
    expect(scenario.rentProfit).toBe(5514);
    expect(likely(scenario.profitDifference)).toBeCloseTo(-3027.88, 8);
    expect(likely(scenario.returnOnInvestment)).toBeCloseTo(2486.12 / 120000, 12);
    expect(likely(scenario.paybackYears)).toBeCloseTo(120000 / 2486.12, 10);
    expect(scenario.breakEvenNights).toBeCloseTo((5514 + 2875) / (0.85 * 36 * 365), 12);
    expect(input).toEqual(before);
  });

  test("reset preserves the API calibrated income and all original calculated results exactly", () => {
    const original = simulatorScenario(input, zero);
    simulatorScenario(input, preset);
    const reset = simulatorScenario(input, { ...zero });
    expect(reset).toEqual(original);
    expect(reset.income).toEqual(input.income);
    expect(reset.airbnbProfit).toEqual({ low: 3450, likely: 4946, high: 6000 });
    expect(reset.active).toBe(false);
  });

  test("each 1% step is a relative change, including occupancy at its upper bound", () => {
    const scenario = simulatorScenario({ ...input, nightsShare: 1 }, { ...zero, nights: -0.01 });
    expect(scenario.nightsShare).toBe(0.99);
    expect(simulatorScenario(input, { ...zero, nights: -0.4 }).nightsShare).toMatchObject({ likely: 0.36 });
    expect(simulatorScenario(input, { ...zero, rate: -0.3 }).nightlyRate).toMatchObject({ likely: 28 });
    expect(simulatorScenario(input, { ...zero, costs: 0.5 }).yearlyCosts).toBe(3750);
  });

  test("tenant rent and costs are unchanged by every adjustment", () => {
    const original = simulatorScenario({ ...input, ownerCosts: 450 }, zero);
    for (const changes of [preset, { nights: -0.4, rate: -0.3, costs: 0.5 }]) {
      expect(simulatorScenario({ ...input, ownerCosts: 450 }, changes).rentProfit).toBe(original.rentProfit);
    }
  });

  test("missing costs leave adjusted public figures available and profit unknown", () => {
    const scenario = simulatorScenario({ ...input, yearlyCosts: null }, preset);
    expect(likely(scenario.income)).toBeCloseTo(6307.2, 8);
    expect(scenario.nightsShare).toMatchObject({ likely: 0.48 });
    for (const key of [
      "yearlyCosts",
      "airbnbProfit",
      "profitDifference",
      "breakEvenNights",
      "returnOnInvestment",
      "paybackYears",
    ] as const) {
      expect(scenario[key]).toBeNull();
    }
    expect(scenario.rentProfit).toBe(5514);
  });

  test("missing purchase price or rent does not fabricate results", () => {
    const scenario = simulatorScenario({ ...input, purchasePrice: null, monthlyRent: null }, preset);
    expect(scenario.returnOnInvestment).toBeNull();
    expect(scenario.paybackYears).toBeNull();
    expect(scenario.rentProfit).toBeNull();
    expect(scenario.breakEvenNights).toBeNull();
    expect(simulatorScenario({ ...input, purchasePrice: 0 }, preset).paybackYears).toBeNull();
  });

  test("zero and negative profits never produce invalid payback or a positive ROI", () => {
    const zeroProfit = simulatorScenario({ ...input, nightlyRate: 0, yearlyCosts: 0 }, preset);
    expect(zeroProfit.airbnbProfit).toMatchObject({ likely: 0 });
    expect(zeroProfit.paybackYears).toBeNull();
    const loss = simulatorScenario({ ...input, yearlyCosts: 15000 }, preset);
    expect(loss.returnOnInvestment).toMatchObject({ likely: expect.any(Number) });
    if (typeof loss.returnOnInvestment !== "object" || !loss.returnOnInvestment)
      throw new Error("Expected bounds");
    expect(loss.returnOnInvestment.high).toBeLessThan(0);
    expect(loss.paybackYears).toBeNull();
  });

  test("non-finite scenarios stay unavailable", () => {
    const result = simulatorScenario(input, { ...zero, rate: Infinity });
    expect(result.income).toBeNull();
    expect(result.airbnbProfit).toBeNull();
    expect(result.paybackYears).toBeNull();
  });
});
