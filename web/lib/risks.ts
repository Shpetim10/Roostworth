// The warnings of the Decision Card. We chose the limits in docs/decisions.md, section "Task 67".
import { describeYears } from "./card";
import { paybackYears, profitGap } from "./finance";
import { count, euro, percent } from "./format";
import type { Prediction } from "./prediction";

export const RISK_LIMITS = Object.freeze({
  /** Years until the better option has paid the flat. */
  payback: 30,
  /** Difference between the two profits, as a share of the better one. */
  gap: 0.1,
  /** Warnings on one card. */
  shown: 3,
});

/** The likely values of one flat. Null means not known, and then the rules that need it do not apply. */
export type Facts = {
  airbnbProfit: number | null;
  tenantProfit: number | null;
  purchasePrice: number | null;
  /** Predicted share of nights booked. */
  nights: number;
  breakEvenNights: number | null;
  area: Pick<
    Prediction["area"],
    "distance_zone" | "evidence" | "uncertain" | "typical_error" | "typical_error_city"
  >;
};

export type Risk = {
  name: "payback" | "close" | "nights" | "few flats" | "larger error";
  text: string;
  /** Where its number comes from. */
  source: "calculated" | "real";
};

type Rule = (facts: Facts) => string | null;

const payback: Rule = ({ airbnbProfit, tenantProfit, purchasePrice }) => {
  if (airbnbProfit === null || !purchasePrice) return null;
  const tenantWins = tenantProfit !== null && tenantProfit > airbnbProfit;
  const profit = tenantWins ? tenantProfit : airbnbProfit;
  const years = paybackYears(purchasePrice, profit);
  if (years === null) {
    const nobody =
      tenantProfit === null ? "Airbnb makes no profit" : "Neither Airbnb nor a tenant makes a profit";
    return `${nobody}, so the purchase price is never paid back: at best the result is ${euro(profit)} a year.`;
  }
  if (years <= RISK_LIMITS.payback) return null;
  const who =
    tenantProfit === null ? "Airbnb" : `Even the better option, ${tenantWins ? "a tenant" : "Airbnb"},`;
  return `${who} needs ${describeYears(years)} years to pay back the purchase price.`;
};

const isClose = ({ airbnbProfit, tenantProfit }: Facts) => {
  const gap = profitGap(airbnbProfit, tenantProfit);
  return gap !== null && gap < RISK_LIMITS.gap;
};

const close: Rule = (facts) =>
  isClose(facts)
    ? `Too close to call: the yearly profits of Airbnb and a tenant are only ${percent(profitGap(facts.airbnbProfit, facts.tenantProfit)!, "en", 1)} apart.`
    : null;

const nights: Rule = (facts) => {
  const { nights, breakEvenNights: needed } = facts;
  // Both would describe the same small gap.
  if (needed === null || nights >= needed || isClose(facts)) return null;
  const predicted = `We predict ${percent(nights, "en", 1)} of nights booked`;
  return needed > 1
    ? `${predicted}, but Airbnb would not match a tenant even with every night booked.`
    : `${predicted}, but Airbnb needs ${percent(needed, "en", 1)} to match a tenant.`;
};

/** The service decides what "few" means, so that the card, the map and the Simulator always agree. */
const fewFlats: Rule = ({ area: { evidence, uncertain } }) => {
  if (!uncertain) return null;
  const near =
    evidence === 0
      ? "No real flat is"
      : `Only ${count(evidence)} real ${evidence === 1 ? "flat is" : "flats are"}`;
  return `${near} within 1 km, so the model is guessing more.`;
};

const largerError: Rule = ({ area }) =>
  area.typical_error > area.typical_error_city
    ? `Our price predictions are ${percent(area.typical_error, "en", 1)} off on average in the ${area.distance_zone} zone, against ${percent(area.typical_error_city, "en", 1)} in all of Tirana.`
    : null;

/** The most serious first. */
const RULES: [Risk["name"], Risk["source"], Rule][] = [
  ["payback", "calculated", payback],
  ["close", "calculated", close],
  ["nights", "calculated", nights],
  ["few flats", "real", fewFlats],
  ["larger error", "calculated", largerError],
];

/** The most serious risks of this flat. Fewer if fewer apply. */
export function findRisks(facts: Facts): Risk[] {
  return RULES.flatMap(([name, source, rule]) => {
    const text = rule(facts);
    return text === null ? [] : [{ name, source, text }];
  }).slice(0, RISK_LIMITS.shown);
}
