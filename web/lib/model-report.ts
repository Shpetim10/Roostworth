import { z } from "zod";

import type { components } from "./api-types";
import { decimal, euro, percent } from "./format";

export type ModelReport = components["schemas"]["ModelReport"];
export type Estimate = components["schemas"]["Estimate"];
export type Version = ModelReport["shipped"];

export const VERSION_ORDER = ["baseline", "tirana_only", "other_cities", "other_cities_tuned"] as const;
export const VERSION_NAMES: Record<Version, string> = {
  baseline: "Baseline",
  tirana_only: "Tirana only",
  other_cities: "Other cities without Tirana tuning",
  other_cities_tuned: "Other cities with Tirana tuning",
};
export const ZONE_ORDER = ["centre", "middle", "edge"] as const;
export const ZONE_NAMES = { centre: "Centre", middle: "Middle", edge: "Edge" } as const;

// Mirror the existing ModelReport contract. A percentage error can exceed 100%.
const amount = z.number().nonnegative();
const count = z.int().nonnegative();
const share = z.number().min(0).max(1);
const estimate = z
  .object({ value: z.number(), low: z.number(), high: z.number() })
  .refine(({ low, high }) => low <= high);
const measures = z.object({
  rate_eur: estimate,
  rate_share: estimate,
  nights: estimate,
  income_eur: estimate,
});
const errorMeasures = measures.refine((errors) =>
  Object.values(errors).every((entry) => [entry.value, entry.low, entry.high].every((value) => value >= 0)),
);
const coverageEstimate = estimate.refine((entry) =>
  [entry.value, entry.low, entry.high].every((value) => value >= 0 && value <= 1),
);
const priceRange = z
  .object({ low: amount, likely: amount, high: amount })
  .refine(({ low, likely, high }) => low <= likely && likely <= high);
const plainErrors = z.object({ rate_eur: amount, rate_share: amount, nights: share });

export const modelReportSchema = z.object({
  example: z.literal(false), // This page only presents a completed, real evaluation.
  model_version: z.string().min(1),
  data_date: z.iso.date(),
  shipped: z.enum(VERSION_ORDER),
  versions: z
    .array(z.object({ version: z.enum(VERSION_ORDER), errors: errorMeasures }))
    .length(4)
    .refine((versions) => new Set(versions.map((entry) => entry.version)).size === 4),
  gain_over_baseline: measures,
  gain_over_tirana_only: measures,
  coverage: z.object({ rate: coverageEstimate, nights: coverageEstimate, income: coverageEstimate }),
  zones: z
    .array(z.object({ distance_zone: z.enum(ZONE_ORDER), flats: count, errors: errorMeasures }))
    .length(3)
    .refine((zones) => new Set(zones.map((entry) => entry.distance_zone)).size === 3),
  worst_flats: z
    .array(
      z.object({
        bedrooms: count.nullable(),
        guests: count.nullable(),
        distance_zone: z.enum(ZONE_ORDER),
        real_rate: amount,
        predicted_rate: priceRange,
        baseline_rate: amount,
      }),
    )
    .length(10),
  suspicious_calendars: z
    .object({ flats: count, flagged: count, all_flats: plainErrors, without_flagged: plainErrors })
    .refine(({ flats, flagged }) => flagged <= flats),
  learned_from: z.object({ tirana_flats: count, other_city_flats: count, other_cities: count }),
  test_flats: count,
  limits: z.array(z.string().min(1)).min(1),
}) satisfies z.ZodType<ModelReport>;

export const points = (value: number) => `${decimal(value * 100, "en", 2)} pp`;
export const precisePercent = (value: number) => percent(value, "en", 2);
export const preciseEuro = (value: number) => euro(value, "en", 2);
export const interval = (entry: Estimate, format: (value: number) => string) =>
  `${format(entry.low)} to ${format(entry.high)}`;

export function gainMeaning(entry: Estimate): string {
  if (entry.low > 0) return "The interval stays above zero, supporting a reduction in error.";
  if (entry.high < 0) return "The interval stays below zero, indicating larger errors.";
  return "The interval includes zero, so a clear improvement has not been established.";
}

export function comparisonSummary(report: ModelReport): string {
  const shipped = report.versions.find((entry) => entry.version === report.shipped)!;
  const lowest = report.versions.every(
    (entry) => shipped.errors.rate_share.value <= entry.errors.rate_share.value,
  );
  return `${lowest ? "The model in use has the lowest measured price error." : "The model in use does not have the lowest measured price error."} ${gainMeaning(report.gain_over_baseline.rate_share)}`;
}

export function comparisonData(report: ModelReport) {
  return VERSION_ORDER.map((version) => {
    const entry = report.versions.find((row) => row.version === version)!;
    const error = entry.errors.rate_share;
    return {
      version,
      name: VERSION_NAMES[version],
      inUse: version === report.shipped,
      value: error.value,
      low: error.low,
      high: error.high,
      error: [error.value - error.low, error.high - error.value],
    };
  });
}

export type FailureNote = {
  reference: string;
  title: string;
  observed: string;
  interpretation: string;
  absoluteError: number;
  percentageError: number;
  direction: "overestimated" | "underestimated";
};

/** Read the reviewed findings verbatim; pair them only when their saved figures match the report. */
export function parseFailures(markdown: string, report: ModelReport): FailureNote[] | null {
  const text = markdown.replace(/\r\n/g, "\n");
  const rows = text.split("\n").filter((line) => /^\| F\d{2} \|/.test(line));
  const entries = [
    ...text.matchAll(
      /^### (F\d{2}): (.+)\n\n\*\*Observed:\*\* ([\s\S]*?) \*\*Most plausible interpretation:\*\* ([\s\S]*?)(?=\n\n### |\n\n## |$)/gm,
    ),
  ];
  if (rows.length !== report.worst_flats.length || entries.length !== rows.length) return null;
  const notes: FailureNote[] = [];
  for (const [index, flat] of report.worst_flats.entries()) {
    const row = rows[index]
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (row.length !== 7) return null;
    const entry = entries[index];
    const reference = `F${String(index + 1).padStart(2, "0")}`;
    const parseMoney = (value: string) => Number(value.replace(/[€,]/g, ""));
    const ends = row[3].match(/^€([\d.,]+) \[€([\d.,]+), €([\d.,]+)\]$/);
    const absoluteError = parseMoney(row[4]);
    const percentageError = Number(row[6].replace("%", ""));
    const direction = flat.predicted_rate.likely > flat.real_rate ? "overestimated" : "underestimated";
    if (
      entry[1] !== reference ||
      row[0] !== reference ||
      row[1] !== flat.distance_zone ||
      !ends ||
      parseMoney(row[2]) !== flat.real_rate ||
      parseMoney(ends[1]) !== flat.predicted_rate.likely ||
      parseMoney(ends[2]) !== flat.predicted_rate.low ||
      parseMoney(ends[3]) !== flat.predicted_rate.high ||
      !Number.isFinite(absoluteError) ||
      Math.abs(absoluteError - Math.abs(flat.predicted_rate.likely - flat.real_rate)) > 0.005 ||
      !Number.isFinite(percentageError) ||
      percentageError < 0 ||
      row[5] !== direction
    )
      return null;
    notes.push({
      reference,
      title: entry[2],
      observed: entry[3].replace(/\*\*/g, "").trim(),
      interpretation: entry[4].replace(/\*\*/g, "").trim(),
      absoluteError,
      percentageError,
      direction,
    });
  }
  return notes;
}
