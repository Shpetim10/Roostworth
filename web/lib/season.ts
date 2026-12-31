// The words around the twelve months of a flat.
import { euro, percent, range } from "./format";
import type { Season, UsualSummer } from "./prediction";

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const SEASON_VIEWS = {
  income: { label: "Income", unit: "EUR per month", format: euro },
  nights: { label: "Nights", unit: "of the month’s nights booked", format: percent },
  rate: { label: "Price", unit: "EUR per night", format: euro },
} as const;
export type SeasonView = keyof typeof SEASON_VIEWS;

/** The chart in one sentence, for screen readers. */
export function seasonSummary({ months }: Pick<Season, "months">, view: SeasonView): string {
  const { label, unit, format } = SEASON_VIEWS[view];
  const sorted = months.toSorted((a, b) => a[view].likely - b[view].likely);
  const say = (entry: Season["months"][number]) => {
    const { low, likely, high } = entry[view];
    return `${MONTH_NAMES[entry.month - 1]} with ${format(likely)}, range ${range(low, high, format)}`;
  };
  return `${label} over the year, ${unit}: lowest in ${say(sorted[0])}; highest in ${say(sorted[11])}.`;
}

/** The usual rhythm of Tirana in one sentence. No area and no flat has a rhythm of its own that we can rely on. */
export function describeSummer({ share, low, high, even_year }: UsualSummer): string {
  return `Across Tirana, about ${percent(share)} of the booked nights in our data are in June to August (${range(low, high, percent)}), against ${percent(even_year)} in an even year.`;
}

/** Winter and summer in one sentence. */
export function compareSeasons({
  summer_income: summer,
  winter_income: winter,
}: Pick<Season, "summer_income" | "winter_income">): string {
  const [warm, cold] = [Math.round(summer.likely), Math.round(winter.likely)];
  const word = warm > cold ? "more than" : warm < cold ? "less than" : "as much as";
  const say = ({ low, likely, high }: Season["summer_income"]) =>
    `${euro(likely)} (${range(low, high, euro)})`;
  return `Summer, June to August, is predicted to bring ${word} winter, December to February: ${say(summer)} against ${say(winter)}.`;
}
