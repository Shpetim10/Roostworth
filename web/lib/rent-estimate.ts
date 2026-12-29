import { z } from "zod";

import type { components } from "./api-types";
import { pinSchema } from "./flat";

export type RentFeature = components["schemas"]["RentRequest"]["features"][number];
export type RentAnswer = components["schemas"]["RentAnswer"];
export type RentRequest = components["schemas"]["RentRequest"];

export const RENT_FEATURE_GROUPS = [
  { name: "Condition", features: ["unfurnished", "newly_renovated", "needs_work"] },
  {
    name: "Building",
    features: ["under_5_years_old", "built_before_1990s", "no_elevator_floor_3_4", "no_elevator_floor_5_up"],
  },
  { name: "Bathrooms", features: ["extra_bathroom", "one_bathroom_fewer"] },
  {
    name: "Facilities and surroundings",
    features: [
      "own_parking",
      "no_air_conditioning",
      "large_terrace",
      "good_view",
      "sunny_most_of_day",
      "hardly_any_sun",
    ],
  },
] as const satisfies readonly { name: string; features: readonly RentFeature[] }[];

export const RENT_FEATURE_LABELS: Record<RentFeature, string> = {
  unfurnished: "Unfurnished",
  newly_renovated: "Newly renovated",
  needs_work: "Needs renovation",
  under_5_years_old: "Under five years old",
  built_before_1990s: "Built before the 1990s",
  no_elevator_floor_3_4: "No elevator, floor 3–4",
  no_elevator_floor_5_up: "No elevator, floor 5 or higher",
  extra_bathroom: "Extra bathroom",
  one_bathroom_fewer: "One bathroom fewer",
  own_parking: "Private parking",
  no_air_conditioning: "No air conditioning",
  large_terrace: "Large terrace",
  good_view: "Good view",
  sunny_most_of_day: "Sunny most of the day",
  hardly_any_sun: "Hardly any sunlight",
};

/** These are the five pairs in RentRequest, not additional restrictions. */
export const RENT_OPPOSITES: readonly (readonly [RentFeature, RentFeature])[] = [
  ["newly_renovated", "needs_work"],
  ["extra_bathroom", "one_bathroom_fewer"],
  ["under_5_years_old", "built_before_1990s"],
  ["no_elevator_floor_3_4", "no_elevator_floor_5_up"],
  ["sunny_most_of_day", "hardly_any_sun"],
];

export function rentType(bedrooms: number): RentRequest["type"] | null {
  return Number.isInteger(bedrooms) && bedrooms >= 0 && bedrooms <= 3
    ? (["studio", "1+1", "2+1", "3+1"] as const)[bedrooms]
    : null;
}

/** Checking an opposite replaces the previous choice, while keeping unrelated features. */
export function toggleRentFeature(
  features: RentFeature[],
  feature: RentFeature,
  checked: boolean,
): RentFeature[] {
  const conflicts = RENT_OPPOSITES.find((pair) => pair.includes(feature));
  return checked
    ? [...features.filter((item) => item !== feature && !conflicts?.includes(item)), feature]
    : features.filter((item) => item !== feature);
}

export const rentSizeSchema = z.number().min(10).max(500).nullable();
const featureSchema = z.enum(Object.keys(RENT_FEATURE_LABELS) as [RentFeature, ...RentFeature[]]);
export const rentRequestSchema = z.strictObject({
  type: z.enum(["studio", "1+1", "2+1", "3+1", "4+1 or larger"]),
  m2: rentSizeSchema,
  pin: pinSchema,
  features: z
    .array(featureSchema)
    .refine((values) => new Set(values).size === values.length)
    .refine((values) => !RENT_OPPOSITES.some((pair) => pair.every((item) => values.includes(item)))),
});
const amount = z.number().min(0);
const rentRange = z
  .object({ low: amount, likely: amount, high: amount })
  .refine(({ low, likely, high }) => low <= likely && likely <= high);
const cluster = z.enum(["A", "B", "C", "D", "E"]);
export const rentAnswerSchema = z.object({
  example: z.boolean(),
  model_version: z.string().min(1),
  data_date: z.iso.date(),
  rent: rentRange,
  cluster,
  steps: z.array(z.object({ label: z.string().min(1), factor: z.number().positive(), rent: amount })).min(1),
  other_clusters: z
    .array(
      z.object({
        cluster,
        zones: z.array(z.string()).min(1),
        rent: rentRange,
      }),
    )
    .max(4),
});

export class RentEstimateError extends Error {
  constructor(public readonly noEstimate: boolean) {
    super(
      noEstimate
        ? "No reference estimate is available for this apartment type. Enter a monthly rent instead."
        : "The rent estimate is unavailable. Please try again.",
    );
  }
}

/** Serialize only the public contract; private money never enters this request. */
export async function fetchRentEstimate(request: RentRequest, signal: AbortSignal): Promise<RentAnswer> {
  const body = rentRequestSchema.parse(request);
  const response = await fetch("/api/rent-estimate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    const error: unknown = await response.json().catch(() => null);
    throw new RentEstimateError(
      response.status === 422 && z.object({ code: z.literal("no_estimate") }).safeParse(error).success,
    );
  }
  return rentAnswerSchema.parse(await response.json());
}
