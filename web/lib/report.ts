// The result of the final test, and the words around it. The files are read in report-files.ts.
import { z } from "zod";

import type { components } from "./api-types";
import { decimal, euro, type Locale, percent, range } from "./format";

type Schemas = components["schemas"];
export type Report = Schemas["ModelReport"];
export type Estimate = Schemas["Estimate"];
type Version = Report["shipped"];

const amount = z.number().nonnegative();
const whole = z.int().nonnegative();
const estimate = z
  .object({ value: z.number(), low: z.number(), high: z.number() })
  .refine(({ low, high }) => low <= high) satisfies z.ZodType<Estimate>;
const measures = z.object({
  rate_eur: estimate,
  rate_share: estimate,
  nights: estimate,
  income_eur: estimate,
});
const version = z.enum(["baseline", "tirana_only", "other_cities", "other_cities_tuned"]);
const zone = z.enum(["centre", "middle", "edge"]);
const plainErrors = z.object({ rate_eur: amount, rate_share: amount, nights: amount });

export const reportSchema = z.object({
  example: z.literal(false), // made-up results are never shown as a test result
  model_version: z.string().min(1),
  data_date: z.iso.date(),
  shipped: version,
  versions: z.array(z.object({ version, errors: measures })).length(4),
  gain_over_baseline: measures,
  gain_over_tirana_only: measures,
  coverage: z.object({ rate: estimate, nights: estimate, income: estimate }),
  zones: z.array(z.object({ distance_zone: zone, flats: whole, errors: measures })).length(3),
  worst_flats: z
    .array(
      z.object({
        bedrooms: whole.nullable(),
        guests: whole.nullable(),
        distance_zone: zone,
        real_rate: amount,
        predicted_rate: z.object({ low: amount, likely: amount, high: amount }),
        baseline_rate: amount,
      }),
    )
    .length(10),
  suspicious_calendars: z.object({
    flats: whole,
    flagged: whole,
    all_flats: plainErrors,
    without_flagged: plainErrors,
  }),
  learned_from: z.object({ tirana_flats: whole, other_city_flats: whole, other_cities: whole }),
  test_flats: whole,
  limits: z.array(z.string().min(1)).min(1),
}) satisfies z.ZodType<Report>;

const marks = z.object({
  lower_error_than_baseline_and_tirana_only: z.boolean(),
  interval_of_gain_over_baseline_above_zero: z.boolean(),
  range_holds_for_70_to_90_percent: z.boolean(),
});

/** What only models/final_test.json has: the pass marks of task 19 and the second comparison of task 38. */
export const marksSchema = z
  .object({
    dry_run: z.literal(false),
    pass_marks: z.object({ rate: marks, nights: marks }),
    times_one_number: z.object({
      gain_of_shipped_over: z.object({ baseline: z.object({ rate_error_percent: estimate }) }),
    }),
  })
  .transform(({ pass_marks, times_one_number }) => {
    const { value, low, high } = times_one_number.gain_of_shipped_over.baseline.rate_error_percent;
    return {
      ...pass_marks,
      // As a share, like every error in the report.
      fairer_gain: { value: value / 100, low: low / 100, high: high / 100 },
    };
  });
export type Marks = z.infer<typeof marksSchema>;

export const PASS_MARKS = {
  lower_error_than_baseline_and_tirana_only: "A smaller error than the simple rule and than Tirana only",
  interval_of_gain_over_baseline_above_zero: "A lead over the simple rule that is hardly luck",
  range_holds_for_70_to_90_percent: "70% to 90% of the real values inside the range",
} as const;

/** The last column of the table in docs/failures.md, one reason per flat. Empty if it does not have exactly
 * the flats 1, 2, 3 and so on, because a reason must never stand at another flat. */
export function reasonsFrom(markdown: string, flats: number): string[] {
  const rows = [...markdown.matchAll(/^\| *(\d+) *\|.*\| *([^|]+?) *\| *$/gm)];
  const inOrder = rows.length === flats && rows.every(([, number], index) => Number(number) === index + 1);
  return inOrder ? rows.map(([, , reason]) => reason) : [];
}

export const VERSIONS: Record<Version, { name: string; about: string }> = {
  baseline: {
    name: "Simple rule",
    about: "The baseline: the middle price of flats with as many bedrooms in the same part of Tirana.",
  },
  tirana_only: { name: "Tirana only", about: "A model that learned from our Tirana flats alone." },
  other_cities: {
    name: "Other cities, not adapted",
    about: "A model that learned from other cities and knows no price in Tirana.",
  },
  other_cities_tuned: {
    name: "Other cities, adapted to Tirana",
    about: "The same model, then corrected with our Tirana flats.",
  },
};

/** The limits are in ml/features.py. */
export const ZONES: Record<Report["zones"][number]["distance_zone"], string> = {
  centre: "Under 1 km from Skanderbeg Square",
  middle: "1 to 1.5 km",
  edge: "Farther out",
};

type Measure = { format: (value: number, locale: Locale) => string; suffix?: string };
export const SHARE: Measure = { format: (value, locale) => percent(value, locale, 1) };
export const POINTS: Measure = { format: (value, locale) => decimal(value * 100, locale), suffix: " points" };
export const CENTS: Measure = { format: (value, locale) => euro(value, locale, 1) };
const EUROS: Measure = { format: (value, locale) => euro(value, locale) };

/** What was measured. `error` and `gain` say how each is written. */
export const MEASURES = [
  { key: "rate_share", name: "Price", unit: "of the real price", error: SHARE, gain: POINTS },
  { key: "rate_eur", name: "Price", unit: "EUR per night", error: CENTS, gain: CENTS },
  { key: "nights", name: "Nights booked", unit: "points of the year", error: POINTS, gain: POINTS },
  { key: "income_eur", name: "Income", unit: "EUR per year", error: EUROS, gain: EUROS },
] as const;

export const write = (value: number, { format, suffix = "" }: Measure) => `${format(value, "en")}${suffix}`;
/** Without the word "points", because it always stands beside a value that has it. */
export const writeRange = ({ low, high }: Estimate, { format }: Measure) => range(low, high, format);
const writeBoth = (result: Estimate, measure: Measure) =>
  `${write(result.value, measure)} (${writeRange(result, measure)})`;

/** The versions in the order of the report, with their price error in percent. */
const priceErrors = ({ versions }: Report) =>
  versions.map(({ version, errors }) => ({ version, error: errors.rate_share }));

/** The headline of the chart. It follows from the numbers, and never says more than "probably": the lead
 * rests on few areas (task 38). */
export function chartTitle(report: Report): string {
  const best = priceErrors(report).reduce((a, b) => (b.error.value < a.error.value ? b : a)).version;
  return best === "other_cities_tuned"
    ? "Learning from other cities, then adapting to Tirana, probably works best"
    : `“${VERSIONS[best].name}” had the smallest price error`;
}

/** The chart in one sentence, for screen readers. */
export function chartSummary(report: Report): string {
  const parts = priceErrors(report).map(
    ({ version, error }) => `${VERSIONS[version].name} ${writeBoth(error, SHARE)}`,
  );
  return `Average price error, in percent of the real price: ${parts.join("; ")}.`;
}

/** Can a gain be zero or less, as far as we know? */
export const canBeLuck = (gain: Estimate) => gain.low <= 0;

/** The gain in words. Never just "better" (task 38). */
export function verdict(gain: Estimate): string {
  if (gain.high < 0) return "Probably worse";
  return canBeLuck(gain) ? "Can be luck" : "Probably better";
}

/** How far ahead the shipped version is for price, and whether that can be luck. */
export function describeLeads({ gain_over_baseline, gain_over_tirana_only }: Report): string {
  const leads = [
    { other: "the simple rule", gain: gain_over_baseline.rate_share },
    { other: "Tirana only", gain: gain_over_tirana_only.rate_share },
  ];
  const text = leads.map(
    ({ other, gain }) =>
      `${write(Math.abs(gain.value), POINTS)} ${gain.value < 0 ? "larger" : "smaller"} than that of ${other} (${writeRange(gain, POINTS)})`,
  );
  const unsure = leads.filter(({ gain }) => canBeLuck(gain)).map(({ other }) => `over ${other}`);
  const doubt = unsure.length > 0 ? ` The lead ${unsure.join(" and ")} can still be luck.` : "";
  return `The price error of the app is ${text.join(" and ")}.${doubt}`;
}

/** The zone with the largest price error, in one sentence. */
export function describeWorstZone({ zones }: Report): string {
  const worst = zones.reduce((a, b) => (b.errors.rate_share.value > a.errors.rate_share.value ? b : a));
  return `The model is weakest in the ${worst.distance_zone} zone: on average ${writeBoth(worst.errors.rate_share, SHARE)} off, measured on ${worst.flats} flats.`;
}
