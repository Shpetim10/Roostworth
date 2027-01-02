// The words and numbers of the Decision Card. Whole euros, because the predictions are not exact to the cent.
import { FINANCE_SETTINGS, type FinanceResult, likely, type PaybackResult } from "./finance";
import { decimal, euro, percent, range } from "./format";
import { MONTH_NAMES } from "./season";

type Figure = { text: string; range?: string };

/** listWords(["a", "b", "c"]) is "a, b and c". */
export const listWords = (words: string[]) => words.join(", ").replace(/, ([^,]*)$/, " and $1");

/** Who earns more in a year, and by how much. `difference` is Airbnb minus tenant. */
export function describeDifference(difference: FinanceResult): Figure | null {
  const value = likely(difference);
  if (value === null) return null;
  const airbnb = value >= 0;
  const text =
    Math.round(value) === 0
      ? "Airbnb and a tenant leave the same yearly profit"
      : `${airbnb ? "Airbnb" : "A tenant"} leaves ${euro(Math.abs(value))} more a year`;
  if (typeof difference !== "object" || difference === null) return { text };
  // Seen from the one who earns more.
  const [low, high] = airbnb ? [difference.low, difference.high] : [-difference.high, -difference.low];
  return {
    text,
    range:
      Math.round(low) < 0
        ? `from ${euro(-low)} less to ${euro(high)} more`
        : `${range(low, high, euro)} more`,
  };
}

/** One digit, so that it can be compared with the nights we predict. */
const share = (value: number) => percent(value, "en", 1);

/** The nights that Airbnb needs to earn more than a tenant. */
export function describeBreakEven(threshold: FinanceResult): Figure | null {
  const value = likely(threshold);
  if (value === null) return null;
  if (value >= 1) return { text: "Airbnb does not earn more than a tenant even with every night booked" };
  return {
    text: `Airbnb wins above ${share(value)} of nights booked, about ${Math.round(value * FINANCE_SETTINGS.daysPerYear)} a year`,
    range:
      typeof threshold === "object" && threshold !== null
        ? threshold.high >= 1
          ? `from ${share(threshold.low)} to every night or more`
          : range(threshold.low, threshold.high, share)
        : undefined,
  };
}

/** Beyond a lifetime, the exact number says nothing. */
const MANY_YEARS = 100;
export const describeYears = (value: number) => (value > MANY_YEARS ? `over ${MANY_YEARS}` : decimal(value));

/** How long until the yearly profit has paid the flat. */
export function describePayback(payback: PaybackResult): Figure {
  const value = likely(payback);
  const text = value === null ? "never, without a profit" : `${describeYears(value)} years`;
  if (typeof payback !== "object" || payback === null) return { text };
  if (payback.low === null || payback.low > MANY_YEARS) return { text };
  return {
    text,
    range:
      payback.high === null
        ? `from ${describeYears(payback.low)} years to never`
        : `${range(payback.low, payback.high, describeYears)} years`,
  };
}

/** describeDate("2026-11-30") is "30 November 2026". */
export function describeDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}
