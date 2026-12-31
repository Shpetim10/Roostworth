import { z } from "zod";

import type { components } from "./api-types";
import { AMENITIES, type Flat, type Pin, pinSchema } from "./flat";

/** The fields of the answer that the Simulator shows. */
export type Prediction = Pick<
  components["schemas"]["PredictAnswer"],
  | "example"
  | "model_version"
  | "data_date"
  | "rate"
  | "nights"
  | "income"
  | "base_rate"
  | "reasons"
  | "upgrades"
  | "area"
>;

const amount = z.number().nonnegative();
const cellSchema = z.string().regex(/^88[0-9a-f]{13}$/);
const range = z
  .object({ low: amount, likely: amount, high: amount })
  .refine(({ low, likely, high }) => low <= likely && likely <= high);
const share = z.number().min(0).max(1);
const shareRange = z
  .object({ low: share, likely: share, high: share })
  .refine(({ low, likely, high }) => low <= likely && likely <= high);

// Validate network data before showing numbers or treating it as a live prediction.
const predictionSchema = z.object({
  example: z.boolean(),
  model_version: z.string().min(1),
  data_date: z.iso.date(),
  rate: range,
  nights: shareRange,
  income: range,
  base_rate: amount,
  reasons: z.array(z.object({ label: z.string().min(1), euros: z.number() })).max(9),
  upgrades: z.array(z.object({ amenity: z.enum(AMENITIES), rate_gain: z.number(), income_gain: z.number() })),
  area: z.object({
    cell: cellSchema,
    distance_zone: z.enum(["centre", "middle", "edge"]),
    zone_rent_level: z.number().positive(),
    evidence: z.int().nonnegative(),
    uncertain: z.boolean(),
    typical_error: amount,
    typical_error_city: amount,
  }),
}) satisfies z.ZodType<Prediction>;

/** When the booked nights of our Tirana flats fall. The same for every flat and every area. */
export type UsualSummer = components["schemas"]["UsualSummer"];

const usualSummerSchema = z
  .object({ share, low: share, high: share, even_year: share })
  .refine(({ low, share, high }) => low <= share && share <= high) satisfies z.ZodType<UsualSummer>;

/** The fields of the map answer that the map shows. */
export type Grid = Pick<
  components["schemas"]["GridAnswer"],
  "example" | "flats" | "learned_from" | "usual_summer"
> & {
  cells: Pick<
    components["schemas"]["GridCell"],
    | "cell"
    | "uncertain"
    | "rate"
    | "nights"
    | "income"
    | "typical_rent"
    | "evidence"
    | "typical_error"
    | "distance_zone"
  >[];
};

const gridSchema = z.object({
  example: z.boolean(),
  cells: z
    .array(
      z.object({
        cell: cellSchema,
        uncertain: z.boolean(),
        evidence: z.int().nonnegative(),
        typical_error: amount,
        distance_zone: z.enum(["centre", "middle", "edge"]),
        rate: range,
        nights: shareRange,
        income: range,
        typical_rent: amount.nullable(),
      }),
    )
    .min(1),
  flats: z.array(pinSchema),
  learned_from: z.object({
    tirana_flats: z.int().nonnegative(),
    other_city_flats: z.int().nonnegative(),
    other_cities: z.int().nonnegative(),
  }),
  usual_summer: usualSummerSchema,
}) satisfies z.ZodType<Grid>;

/** Real flats like the one of the user, the most similar first. */
export type Similar = Pick<components["schemas"]["SimilarAnswer"], "example" | "flats">;

const similarSchema = z.object({
  example: z.boolean(),
  flats: z
    .array(
      z.object({
        position: pinSchema,
        bedrooms: z.int().nonnegative().nullable(),
        guests: z.int().nonnegative().nullable(),
        rate: amount,
        nights: share,
        distance: amount,
      }),
    )
    .min(1),
}) satisfies z.ZodType<Similar>;

/** The twelve months of the flat. Their likely incomes add up to the yearly income of the prediction. */
export type Season = Pick<
  components["schemas"]["SeasonAnswer"],
  "example" | "months" | "winter_income" | "summer_income" | "usual_summer"
>;

const seasonSchema = z.object({
  example: z.boolean(),
  months: z
    .array(z.object({ month: z.int(), nights: shareRange, rate: range, income: range }))
    .length(12)
    .refine((months) => months.every(({ month }, index) => month === index + 1)),
  winter_income: range,
  summer_income: range,
  usual_summer: usualSummerSchema,
}) satisfies z.ZodType<Season>;

/** The group of flats that this flat competes with. */
export type Segment = Pick<
  components["schemas"]["SegmentAnswer"],
  "example" | "name" | "size" | "typical_rate" | "typical_stay" | "description"
>;

const segmentSchema = z.object({
  example: z.boolean(),
  name: z.string().min(1),
  size: z.int().nonnegative(),
  typical_rate: amount,
  typical_stay: z.number().min(1).nullable(),
  description: z.string().min(1),
}) satisfies z.ZodType<Segment>;

async function post(path: string, body: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Prediction unavailable");
  return response.json();
}

/** Uses the existing same-origin proxy. The caller supplies only serialized FlatAtPin, never money. */
export async function fetchPrediction(body: string, signal: AbortSignal): Promise<Prediction> {
  return predictionSchema.parse(await post("/api/predict", body, signal));
}

/** The same flat in every hexagon. */
export async function fetchGrid(flat: Flat, signal: AbortSignal): Promise<Grid> {
  return gridSchema.parse(await post("/api/predict-grid", JSON.stringify({ flat }), signal));
}

export async function fetchSeason(flat: Flat, pin: Pin, signal: AbortSignal): Promise<Season> {
  return seasonSchema.parse(await post("/api/season", JSON.stringify({ flat, pin }), signal));
}

/** `rate` is the likely price per night that /predict gave this flat. */
export async function fetchSegment(
  flat: Flat,
  pin: Pin,
  rate: number,
  signal: AbortSignal,
): Promise<Segment> {
  return segmentSchema.parse(await post("/api/segment", JSON.stringify({ flat, pin, rate }), signal));
}

export async function fetchSimilar(flat: Flat, pin: Pin, signal: AbortSignal): Promise<Similar> {
  return similarSchema.parse(await post("/api/similar", JSON.stringify({ flat, pin }), signal));
}
