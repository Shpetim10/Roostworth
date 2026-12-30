import { profitDifference, profitFromIncome, rentProfit, type FinanceResult } from "./finance";
import type { Money } from "./flat";
import { euro } from "./format";
import type { Grid } from "./prediction";

export type MapMoney = Pick<Money, "yearlyCosts" | "ownerCosts">;
export const NO_MAP_MONEY: MapMoney = { yearlyCosts: null, ownerCosts: null };
type ProfitRange = Exclude<FinanceResult, number | null>;
export type MapRental = { airbnb: ProfitRange | null; tenant: number | null; difference: ProfitRange | null };
const asRange = (value: FinanceResult) => (typeof value === "object" ? value : null);

/** Read-only composition of the calibrated API income and existing financial engine. */
export function mapRental(cell: Grid["cells"][number], money: MapMoney = NO_MAP_MONEY): MapRental {
  const airbnb = asRange(profitFromIncome(cell.income, money.yearlyCosts));
  const tenant = rentProfit(cell.typical_rent, money.ownerCosts);
  return { airbnb, tenant, difference: asRange(profitDifference(airbnb, tenant)) };
}

/** Display bands only, in EUR/year; never used by predictions or financial formulas. */
export const RENTAL_LIMITS = [-3000, -1000, -100, 100, 1000, 3000] as const;
export const RENTAL_NEUTRAL = 100;
export function rentalColour(difference: number | null): number | null {
  if (difference === null || !Number.isFinite(difference)) return null;
  if (difference <= RENTAL_NEUTRAL && difference >= -RENTAL_NEUTRAL) return 3;
  return RENTAL_LIMITS.filter((limit) => difference >= limit).length;
}

export function rentalWinner(difference: number | null): string {
  const colour = rentalColour(difference);
  return colour === null
    ? "Comparison unavailable"
    : colour === 3
      ? "Approximately equal"
      : colour < 3
        ? "Long-term rental has higher estimated net profit"
        : "Airbnb has higher estimated net profit";
}

export const RENTAL_LEGEND = [
  { colour: 0, text: "below -€3,000", compact: "<−3k" },
  { colour: 1, text: "-€3,000 to below -€1,000", compact: "−3k – −1k" },
  { colour: 2, text: "-€1,000 to below -€100", compact: "−1k – −100" },
  { colour: 3, text: "-€100 to +€100 inclusive (approximately equal)", compact: "±100" },
  { colour: 4, text: "above +€100 to below +€1,000", compact: ">100 – 1k" },
  { colour: 5, text: "+€1,000 to below +€3,000", compact: "1k – 3k" },
  { colour: 6, text: "+€3,000 or more", compact: "≥3k" },
] as const;

/** Shorten presentation only: all thresholds retain their exact numeric value. */
export function compactLegend(text: string): string {
  return text
    .replace(/€([\d,]+)/g, (_, digits: string) => {
      const value = Number(digits.replaceAll(",", ""));
      return value >= 1000 && value % 100 === 0 ? `${value / 1000}k` : digits;
    })
    .replace(/^about /, "≈")
    .replace(/^under /, "<")
    .replace(/ or more$/, "+")
    .replaceAll(" to ", " – ");
}

export const signedEuro = (value: number) => (value > 0 ? `+${euro(value)}` : euro(value));
