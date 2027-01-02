// Task 32 / blueprint Appendix B. These are project assumptions, pending Task 33's human tax check.
import type { components } from "./api-types";
import type { Money } from "./flat";

export const FINANCE_SETTINGS = Object.freeze({
  tax: 0.15,
  emptyWeeks: 0.05,
  ownerCosts: 300,
  daysPerYear: 365,
  monthsPerYear: 12,
  rentTolerance: 0.1,
});

type Range = components["schemas"]["Range"];
type ProfitRange = components["schemas"]["ProfitRange"];
type Scalar = number | null | undefined;
export type FinanceInput = Scalar | Range;
export type FinanceResult = number | ProfitRange | null;
/** Null endpoints mean there is no finite, meaningful payback at that bound. */
export type PaybackRange = { [Key in keyof Range]: number | null };
export type PaybackResult = number | PaybackRange | null;
type Domain = "amount" | "positive" | "share" | "signed";
type Argument = readonly [FinanceInput, Domain];

function isRange(value: FinanceInput): value is Range {
  return typeof value === "object" && value !== null;
}

function valid(value: FinanceInput, domain: Domain): boolean {
  if (isRange(value)) {
    return (
      value.low <= value.likely &&
      value.likely <= value.high &&
      [value.low, value.likely, value.high].every((bound) => valid(bound, domain))
    );
  }
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    (domain === "signed" || (domain === "positive" ? value > 0 : value >= 0)) &&
    (domain !== "share" || value <= 1)
  );
}

function finite(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}

function bound(value: FinanceInput, key: keyof Range): number {
  // Called only after validation has excluded missing and invalid values.
  return isRange(value) ? value[key] : (value as number);
}

/** The likely value of a result, with or without a range. */
export const likely = (value: FinanceResult | PaybackResult): number | null =>
  typeof value === "number" ? value : (value?.likely ?? null);

/** Evaluate all interval corners: costs subtract and a denominator may reverse the order.
 * These are conservative arithmetic bounds, not a new statistical confidence interval.
 */
function calculate(
  args: readonly Argument[],
  operation: (...values: number[]) => number | null,
): FinanceResult {
  if (!args.every(([value, domain]) => valid(value, domain))) return null;
  const likely = operation(...args.map(([value]) => bound(value, "likely")));
  if (likely === null || !Number.isFinite(likely)) return null;
  if (!args.some(([value]) => isRange(value))) return likely;
  const corners = args
    .reduce<number[][]>(
      (rows, [value]) =>
        rows.flatMap((row) =>
          isRange(value)
            ? [
                [...row, value.low],
                [...row, value.high],
              ]
            : [[...row, bound(value, "likely")]],
        ),
      [[]],
    )
    .map((values) => operation(...values));
  if (corners.some((value) => value === null || !Number.isFinite(value))) return null;
  const values = corners.filter((value): value is number => value !== null);
  return { low: Math.min(...values), likely, high: Math.max(...values) };
}

export function airbnbIncome(nightlyRate: Scalar, nightsShare: Scalar): number | null;
export function airbnbIncome(nightlyRate: FinanceInput, nightsShare: FinanceInput): FinanceResult;
export function airbnbIncome(nightlyRate: FinanceInput, nightsShare: FinanceInput): FinanceResult {
  return calculate(
    [
      [nightlyRate, "amount"],
      [nightsShare, "share"],
    ],
    (rate, nights) => rate * nights * FINANCE_SETTINGS.daysPerYear,
  );
}

export function incomeTax(income: Scalar): number | null;
export function incomeTax(income: FinanceInput): FinanceResult;
export function incomeTax(income: FinanceInput): FinanceResult {
  return calculate([[income, "amount"]], (income) => income * FINANCE_SETTINGS.tax);
}

/** Apply tax and costs directly to income, preserving a supplied API income range.
 * Prefer this when the model already supplies calibrated income bounds.
 */
export function profitFromIncome(income: Scalar, yearlyCosts: Scalar): number | null;
export function profitFromIncome(income: FinanceInput, yearlyCosts: FinanceInput): FinanceResult;
export function profitFromIncome(income: FinanceInput, yearlyCosts: FinanceInput): FinanceResult {
  return calculate(
    [
      [income, "amount"],
      [yearlyCosts, "amount"],
    ],
    (income, costs) => income * (1 - FINANCE_SETTINGS.tax) - costs,
  );
}

export function airbnbProfit(nightlyRate: Scalar, nightsShare: Scalar, yearlyCosts: Scalar): number | null;
export function airbnbProfit(
  nightlyRate: FinanceInput,
  nightsShare: FinanceInput,
  yearlyCosts: FinanceInput,
): FinanceResult;
export function airbnbProfit(
  nightlyRate: FinanceInput,
  nightsShare: FinanceInput,
  yearlyCosts: FinanceInput,
): FinanceResult {
  return profitFromIncome(airbnbIncome(nightlyRate, nightsShare), yearlyCosts);
}

/** Income after the assumed vacant weeks, before tax and owner costs. */
export function rentIncome(monthlyRent: Scalar): number | null;
export function rentIncome(monthlyRent: FinanceInput): FinanceResult;
export function rentIncome(monthlyRent: FinanceInput): FinanceResult {
  return calculate(
    [[monthlyRent, "amount"]],
    (rent) => rent * FINANCE_SETTINGS.monthsPerYear * (1 - FINANCE_SETTINGS.emptyWeeks),
  );
}

export function rentProfit(monthlyRent: Scalar, ownerCosts?: Scalar): number | null;
export function rentProfit(monthlyRent: FinanceInput, ownerCosts?: FinanceInput): FinanceResult;
export function rentProfit(
  monthlyRent: FinanceInput,
  ownerCosts: FinanceInput = FINANCE_SETTINGS.ownerCosts,
): FinanceResult {
  return profitFromIncome(rentIncome(monthlyRent), ownerCosts ?? FINANCE_SETTINGS.ownerCosts);
}

/** Signed yearly advantage of Airbnb over a tenant, preserving supplied income bounds. */
export function profitDifference(airbnb: Scalar, tenant: Scalar): number | null;
export function profitDifference(airbnb: FinanceInput, tenant: FinanceInput): FinanceResult;
export function profitDifference(airbnb: FinanceInput, tenant: FinanceInput): FinanceResult {
  return calculate(
    [
      [airbnb, "signed"],
      [tenant, "signed"],
    ],
    (airbnb, tenant) => airbnb - tenant,
  );
}

/** How far apart two yearly profits are, as a share of the better one. Null if the better one is no profit. */
export function profitGap(airbnb: Scalar, tenant: Scalar): number | null {
  if (!valid(airbnb, "signed") || !valid(tenant, "signed")) return null;
  const better = Math.max(airbnb as number, tenant as number);
  return better > 0 ? finite(Math.abs((airbnb as number) - (tenant as number)) / better) : null;
}

/** Values above 1 are retained: the contract says they mean Airbnb cannot win at feasible occupancy.
 * A negative algebraic threshold is not an occupancy share and returns null.
 */
export function breakEvenNights(
  tenantProfit: Scalar,
  yearlyCosts: Scalar,
  nightlyRate: Scalar,
): number | null;
export function breakEvenNights(
  tenantProfit: FinanceInput,
  yearlyCosts: FinanceInput,
  nightlyRate: FinanceInput,
): FinanceResult;
export function breakEvenNights(
  tenantProfit: FinanceInput,
  yearlyCosts: FinanceInput,
  nightlyRate: FinanceInput,
): FinanceResult {
  return calculate(
    [
      [tenantProfit, "signed"],
      [yearlyCosts, "amount"],
      [nightlyRate, "positive"],
    ],
    (profit, costs, rate) => {
      const numerator = finite(profit + costs);
      const denominator = finite((1 - FINANCE_SETTINGS.tax) * rate * FINANCE_SETTINGS.daysPerYear);
      return numerator === null || numerator < 0 || denominator === null || denominator <= 0
        ? null
        : finite(numerator / denominator);
    },
  );
}

/** Annual return as a share, including a negative return for a real loss. */
export function returnOnInvestment(
  profit: Scalar,
  purchasePrice: Money["purchasePrice"] | undefined,
): number | null;
export function returnOnInvestment(profit: FinanceInput, purchasePrice: FinanceInput): FinanceResult;
export function returnOnInvestment(profit: FinanceInput, purchasePrice: FinanceInput): FinanceResult {
  return calculate(
    [
      [profit, "signed"],
      [purchasePrice, "positive"],
    ],
    (profit, price) => profit / price,
  );
}

export function paybackYears(
  purchasePrice: Money["purchasePrice"] | undefined,
  profit: Scalar,
): number | null;
export function paybackYears(purchasePrice: FinanceInput, profit: FinanceInput): PaybackResult;
export function paybackYears(purchasePrice: FinanceInput, profit: FinanceInput): PaybackResult {
  if (!valid(purchasePrice, "positive") || !valid(profit, "signed")) return null;
  const divide = (price: number, profit: number) => {
    const years = profit > 0 ? finite(price / profit) : null;
    return years !== null && years > 0 ? years : null;
  };
  const likely = divide(bound(purchasePrice, "likely"), bound(profit, "likely"));
  if (!isRange(purchasePrice) && !isRange(profit)) return likely;
  const result = {
    low: divide(bound(purchasePrice, "low"), bound(profit, "high")),
    likely,
    high: divide(bound(purchasePrice, "high"), bound(profit, "low")),
  };
  return Object.values(result).every((value) => value === null) ? null : result;
}

/** Yearly income an upgrade adds for each euro it costs once, before tax. Null without a cost above zero. */
export function gainPerEuro(yearlyGain: Scalar, cost: Scalar): number | null {
  if (!valid(yearlyGain, "signed") || !valid(cost, "positive")) return null;
  return finite((yearlyGain as number) / (cost as number));
}

/** Increase is a proportional rise (1050 / 900 - 1), not a euro difference. */
export function emptyMonths(increase: Scalar): number | null;
export function emptyMonths(increase: FinanceInput): FinanceResult;
export function emptyMonths(increase: FinanceInput): FinanceResult {
  return calculate(
    [[increase, "amount"]],
    (increase) => FINANCE_SETTINGS.monthsPerYear * (increase / (1 + increase)),
  );
}

export type RentComparison = "below_estimate" | "within_estimate" | "high_but_possible" | "above_range";

/** Exact +/-10% and the reference high endpoint are inclusive. A price beyond high is always above_range. */
export function compareOwnRent(
  ownRent: Money["ownRent"] | undefined,
  reference: Range | null | undefined,
): RentComparison | null {
  if (
    !valid(ownRent, "amount") ||
    !isRange(reference) ||
    !valid(reference, "amount") ||
    reference.likely <= 0
  )
    return null;
  const rent = ownRent as number;
  if (rent > reference.high) return "above_range";
  if (rent < reference.likely * (1 - FINANCE_SETTINGS.rentTolerance)) return "below_estimate";
  if (rent <= reference.likely * (1 + FINANCE_SETTINGS.rentTolerance)) return "within_estimate";
  return "high_but_possible";
}

/** Task 58 presentation amounts; existing comparison and vacancy formulas stay authoritative. */
export function ownRentAnalysis(
  ownRent: Money["ownRent"] | undefined,
  reference: Range | null | undefined,
): { category: RentComparison; yearlyDifference: number | null; extraEmptyMonths: number | null } | null {
  const category = compareOwnRent(ownRent, reference);
  if (category === null || ownRent == null || reference == null) return null;
  return {
    category,
    // Asking-rent gap at twelve fully occupied months, not a promised profit gain.
    yearlyDifference:
      category === "below_estimate"
        ? finite((reference.likely - ownRent) * FINANCE_SETTINGS.monthsPerYear)
        : null,
    extraEmptyMonths: ownRent > reference.likely ? emptyMonths(finite(ownRent / reference.likely - 1)) : null,
  };
}

export type StressInput = {
  nightlyRate: FinanceInput;
  nightsShare: FinanceInput;
  yearlyCosts: FinanceInput;
  purchasePrice?: Money["purchasePrice"];
  monthlyRent?: FinanceInput;
  ownerCosts?: FinanceInput;
};
export type StressChanges = { rate: number; nights: number; costs: number };
export type StressResult = {
  nightlyRate: FinanceResult;
  nightsShare: FinanceResult;
  yearlyCosts: FinanceResult;
  income: FinanceResult;
  airbnbProfit: FinanceResult;
  rentProfit: FinanceResult;
  profitDifference: FinanceResult;
  breakEvenNights: FinanceResult;
  returnOnInvestment: FinanceResult;
  paybackYears: PaybackResult;
};

/** Proportional changes, not percentage points. Costs here are Airbnb yearly costs; tenant costs stay fixed. */
export function stress(input: StressInput, changes: Partial<StressChanges> = {}): StressResult | null {
  const shifts = { rate: changes.rate ?? 0, nights: changes.nights ?? 0, costs: changes.costs ?? 0 };
  if (!Object.values(shifts).every((value) => Number.isFinite(value) && value >= -1)) return null;
  const nightlyRate = calculate([[input.nightlyRate, "amount"]], (rate) => rate * (1 + shifts.rate));
  const nightsShare = calculate([[input.nightsShare, "share"]], (nights) =>
    Math.min(1, Math.max(0, nights * (1 + shifts.nights))),
  );
  const yearlyCosts = calculate([[input.yearlyCosts, "amount"]], (costs) => costs * (1 + shifts.costs));
  if (nightlyRate === null || nightsShare === null || yearlyCosts === null) return null;
  const profit = airbnbProfit(nightlyRate, nightsShare, yearlyCosts);
  const tenantProfit = rentProfit(input.monthlyRent, input.ownerCosts);
  return {
    nightlyRate,
    nightsShare,
    yearlyCosts,
    income: airbnbIncome(nightlyRate, nightsShare),
    airbnbProfit: profit,
    rentProfit: tenantProfit,
    profitDifference: calculate(
      [
        [profit, "signed"],
        [tenantProfit, "signed"],
      ],
      (airbnb, tenant) => airbnb - tenant,
    ),
    breakEvenNights: breakEvenNights(tenantProfit, yearlyCosts, nightlyRate),
    returnOnInvestment: returnOnInvestment(profit, input.purchasePrice),
    paybackYears: paybackYears(input.purchasePrice, profit),
  };
}

export type SimulatorScenario = StressResult & { active: boolean };

/** Zero shifts use the calibrated income supplied by the API exactly. Active scenarios
 * use stress()'s arithmetic bounds, which are not statistical prediction intervals.
 * Unknown costs must not hide public rate/nights/income or imply a zero-cost profit.
 */
export function simulatorScenario(
  input: StressInput & { income: FinanceInput },
  changes: StressChanges,
): SimulatorScenario {
  const active = Object.values(changes).some((value) => value !== 0);
  const adjusted = active ? stress({ ...input, yearlyCosts: input.yearlyCosts ?? 0 }, changes) : null;
  const nightlyRate = active ? (adjusted?.nightlyRate ?? null) : (input.nightlyRate ?? null);
  const nightsShare = active ? (adjusted?.nightsShare ?? null) : (input.nightsShare ?? null);
  const income = active ? (adjusted?.income ?? null) : (input.income ?? null);
  const yearlyCosts =
    input.yearlyCosts == null ? null : active ? (adjusted?.yearlyCosts ?? null) : input.yearlyCosts;
  const profit = profitFromIncome(income, yearlyCosts);
  const tenant = rentProfit(input.monthlyRent, input.ownerCosts);
  const rate = isRange(nightlyRate) ? nightlyRate.likely : nightlyRate;
  return {
    active,
    nightlyRate,
    nightsShare,
    yearlyCosts,
    income,
    airbnbProfit: profit,
    rentProfit: tenant,
    profitDifference: profitDifference(profit, tenant),
    breakEvenNights: breakEvenNights(tenant, yearlyCosts, rate),
    returnOnInvestment: returnOnInvestment(profit, input.purchasePrice),
    paybackYears: paybackYears(input.purchasePrice, profit),
  };
}
