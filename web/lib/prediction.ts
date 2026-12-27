import { z } from "zod";

import type { components } from "./api-types";

/** Only the frozen response fields consumed by Task 34. Other response fields are left to later tasks. */
export type Prediction = Pick<
  components["schemas"]["PredictAnswer"],
  "example" | "model_version" | "data_date" | "rate" | "nights" | "income" | "area"
>;

const amount = z.number().nonnegative();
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
  area: z.object({
    cell: z.string().regex(/^88[0-9a-f]{13}$/),
    distance_zone: z.enum(["centre", "middle", "edge"]),
    zone_rent_level: z.number().positive(),
    evidence: z.int().nonnegative(),
    uncertain: z.boolean(),
    typical_error: amount,
    typical_error_city: amount,
  }),
}) satisfies z.ZodType<Prediction>;

/** Uses the existing same-origin proxy. The caller supplies only serialized FlatAtPin, never money. */
export async function fetchPrediction(body: string, signal: AbortSignal): Promise<Prediction> {
  const response = await fetch("/api/predict", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Prediction unavailable");
  const value: unknown = await response.json();
  return predictionSchema.parse(value);
}
