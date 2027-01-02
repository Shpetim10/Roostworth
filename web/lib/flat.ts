// The flat, its pin and the money of the user, and how they travel.
// The flat and the pin go after the ? of the address. Money never does: it stays in the browser, or goes
// after the # of a share link, which browsers do not send to a server.
import { z } from "zod";

import type { components } from "./api-types";
import { count } from "./format";

export type Flat = components["schemas"]["Flat"];
export type Pin = components["schemas"]["Pin"];
/** A flat and where it stands. The pin is null until the user sets one. */
export type Place = { flat: Flat; pin: Pin | null };

export const AMENITIES = [
  "wifi",
  "air_conditioning",
  "heating",
  "tv",
  "kitchen",
  "washer",
  "dryer",
  "dishwasher",
  "microwave",
  "oven",
  "coffee_maker",
  "hair_dryer",
  "iron",
  "dedicated_workspace",
  "elevator",
  "private_entrance",
  "patio_or_balcony",
  "backyard",
  "bbq_grill",
  "pool",
  "gym",
  "bathtub",
  "indoor_fireplace",
  "free_parking_on_premises",
  "paid_parking_on_premises",
  "free_street_parking",
  "crib",
  "high_chair",
  "pets_allowed",
  "long_term_stays_allowed",
] as const;
export type Amenity = (typeof AMENITIES)[number];

/** What the screens call them. */
export const AMENITY_LABELS: Record<Amenity, string> = {
  wifi: "Wi-Fi",
  air_conditioning: "Air conditioning",
  heating: "Heating",
  tv: "TV",
  kitchen: "Kitchen",
  washer: "Washer",
  dryer: "Dryer",
  dishwasher: "Dishwasher",
  microwave: "Microwave",
  oven: "Oven",
  coffee_maker: "Coffee maker",
  hair_dryer: "Hair dryer",
  iron: "Iron",
  dedicated_workspace: "Dedicated workspace",
  elevator: "Elevator",
  private_entrance: "Private entrance",
  patio_or_balcony: "Patio or balcony",
  backyard: "Backyard",
  bbq_grill: "BBQ grill",
  pool: "Pool",
  gym: "Gym",
  bathtub: "Bathtub",
  indoor_fireplace: "Indoor fireplace",
  free_parking_on_premises: "Free on-site parking",
  paid_parking_on_premises: "Paid on-site parking",
  free_street_parking: "Free street parking",
  crib: "Crib",
  high_chair: "High chair",
  pets_allowed: "Pets allowed",
  long_term_stays_allowed: "Long-term stays allowed",
};

/** "3 bedrooms, 8 guests". The sources do not know either for every flat. */
export function describeSize({
  bedrooms,
  guests,
}: {
  bedrooms: number | null;
  guests: number | null;
}): string {
  const parts = [];
  if (bedrooms === null) parts.push("Bedrooms not known");
  else if (bedrooms === 0) parts.push("Studio");
  else parts.push(`${count(bedrooms)} ${bedrooms === 1 ? "bedroom" : "bedrooms"}`);
  if (guests === null) parts.push("guests not known");
  else parts.push(`${count(guests)} ${guests === 1 ? "guest" : "guests"}`);
  return parts.join(", ");
}

/** The same fields and limits as Flat in api/schemas.py. The tests compare the two. */
export const flatSchema = z.strictObject({
  bedrooms: z.int().min(0).max(6),
  guests: z.int().min(1).max(16),
  beds: z.int().min(1).max(16),
  baths: z.number().min(0.5).max(6).multipleOf(0.5),
  amenities: z.array(z.enum(AMENITIES)).refine((list) => new Set(list).size === list.length),
  min_nights: z.int().min(1).max(30).nullable(),
  professional_management: z.boolean().nullable(),
  cleaning_fee: z.number().min(0).max(200).nullable(),
});

export const pinSchema = z.strictObject({
  lat: z.number().min(41.29).max(41.354),
  lng: z.number().min(19.773).max(19.861),
});

const amount = z.number().min(0).nullable();

/** What the user typed, in euros. Null means not entered. */
export const moneySchema = z.strictObject({
  purchasePrice: amount,
  /** Per year */
  yearlyCosts: amount,
  /** Costs of the owner with a long-term tenant, per year */
  ownerCosts: amount,
  /** Long-term rent the user knows, per month */
  ownRent: amount,
});
export type Money = z.infer<typeof moneySchema>;

/** Where the rent comes from. Only an estimate has a range. */
export type RentOrigin = {
  source: "entered" | "reference" | "example-reference";
  range: RentRange | null;
};
export type RentRange = { low: number; likely: number; high: number };
export const ENTERED: RentOrigin = { source: "entered", range: null };

/** Where the form starts. Shortest stay and cleaning fee are typical values of the Tirana tuning half: left
 * empty, the model fills in those of other cities, which usually lowers the price. */
export const DEFAULT_FLAT: Flat = {
  bedrooms: 2,
  guests: 4,
  beds: 2,
  baths: 1,
  amenities: ["wifi", "air_conditioning", "washer"],
  min_nights: 1,
  professional_management: null,
  cleaning_fee: 8,
};

export const NO_MONEY: Money = { purchasePrice: null, yearlyCosts: null, ownerCosts: null, ownRent: null };

function valid<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
  const result = schema.safeParse(value);
  return result.success ? result.data : fallback;
}

function readNumber(params: URLSearchParams, name: string): number | undefined {
  const text = params.get(name)?.trim();
  return text ? Number(text) : undefined;
}

/** For fields that may be empty: "min_nights=" was left empty by the user, no min_nights at all is missing. */
function readOptional(params: URLSearchParams, name: string): number | null | undefined {
  return params.get(name)?.trim() === "" ? null : readNumber(params, name);
}

// Each amount is checked alone, so one broken value does not cost the user the others.
function readMoney(value: (name: keyof Money) => unknown): Money {
  const read = (name: keyof Money) => valid(amount, value(name), null);
  return {
    purchasePrice: read("purchasePrice"),
    yearlyCosts: read("yearlyCosts"),
    ownerCosts: read("ownerCosts"),
    ownRent: read("ownRent"),
  };
}

const rentOriginSchema = z.object({
  source: z.enum(["reference", "example-reference"]),
  // Missing if an older version of the app saved it. Without both, the estimate has no range.
  low: amount.catch(null),
  high: amount.catch(null),
});

/** Where a saved or shared rent comes from. Whatever is not clearly an estimate counts as typed. */
export function readRentOrigin(rent: number | null, saved: unknown): RentOrigin {
  const result = rentOriginSchema.safeParse(saved);
  if (rent === null || !result.success) return ENTERED;
  const { source, low, high } = result.data;
  const inOrder = low !== null && high !== null && low <= rent && rent <= high;
  return { source, range: inOrder ? { low, likely: rent, high } : null };
}

// The address

/** The part after the ?. Leaves out professional_management, which the app always sends empty. A field the
 * user left empty stays in it without a value, because a missing one gets its default. */
export function placeToQuery({ flat, pin }: Place): string {
  const params = new URLSearchParams({
    bedrooms: String(flat.bedrooms),
    guests: String(flat.guests),
    beds: String(flat.beds),
    baths: String(flat.baths),
    amenities: flat.amenities.join(" "),
    min_nights: String(flat.min_nights ?? ""),
    cleaning_fee: String(flat.cleaning_fee ?? ""),
  });
  if (pin) {
    params.set("lat", String(pin.lat));
    params.set("lng", String(pin.lng));
  }
  return params.toString();
}

/** Never fails: a field that is missing or broken gets its default, a broken pin becomes null. */
export function queryToPlace(query: string): Place {
  const params = new URLSearchParams(query);
  const { shape } = flatSchema;
  const number = (name: string) => readNumber(params, name);
  return {
    flat: {
      bedrooms: valid(shape.bedrooms, number("bedrooms"), DEFAULT_FLAT.bedrooms),
      guests: valid(shape.guests, number("guests"), DEFAULT_FLAT.guests),
      beds: valid(shape.beds, number("beds"), DEFAULT_FLAT.beds),
      baths: valid(shape.baths, number("baths"), DEFAULT_FLAT.baths),
      amenities: valid(
        shape.amenities,
        params.get("amenities")?.split(" ").filter(Boolean),
        DEFAULT_FLAT.amenities,
      ),
      min_nights: valid(shape.min_nights, readOptional(params, "min_nights"), DEFAULT_FLAT.min_nights),
      professional_management: DEFAULT_FLAT.professional_management,
      cleaning_fee: valid(
        shape.cleaning_fee,
        readOptional(params, "cleaning_fee"),
        DEFAULT_FLAT.cleaning_fee,
      ),
    },
    pin: valid(pinSchema.nullable(), { lat: number("lat"), lng: number("lng") }, null),
  };
}

// The share link

/** A link that holds everything, money too. `page` is an address without ? and #. */
export function shareLink(page: string, place: Place, money: Money, rent: RentOrigin = ENTERED): string {
  const params = new URLSearchParams(placeToQuery(place));
  for (const [name, value] of Object.entries(money)) {
    if (value !== null) params.set(name, String(value));
  }
  if (money.ownRent !== null && rent.source !== "entered") {
    params.set("rentSource", rent.source);
    if (rent.range) {
      params.set("rentLow", String(rent.range.low));
      params.set("rentHigh", String(rent.range.high));
    }
  }
  return `${page}#${params}`;
}

/** Reads the part after the #. Null if it does not come from a share link. `rent` is missing if it was typed. */
export function readShareLink(hash: string): { place: Place; money: Money; rent?: RentOrigin } | null {
  const text = hash.replace(/^#/, "");
  const params = new URLSearchParams(text);
  if (!params.has("bedrooms")) return null;
  const money = readMoney((name) => readNumber(params, name));
  const rent = readRentOrigin(money.ownRent, {
    source: params.get("rentSource"),
    low: readNumber(params, "rentLow"),
    high: readNumber(params, "rentHigh"),
  });
  return { place: queryToPlace(text), money, ...(rent.source !== "entered" && { rent }) };
}

// The browser's storage. Even asking for it can fail, so it is passed in as a function.

export const MONEY_KEY = "roostworth-money";
type GetStorage = () => Pick<Storage, "getItem" | "setItem">;

export function loadMoney(getStorage: GetStorage): Money {
  try {
    const saved: unknown = JSON.parse(getStorage().getItem(MONEY_KEY) ?? "{}");
    return readMoney((name) => (saved as Record<string, unknown>)[name]);
  } catch {
    return NO_MONEY;
  }
}

/** If the storage is blocked or full, nothing happens. The money then lasts until the page is reloaded. */
export function saveMoney(money: Money, getStorage: GetStorage): void {
  try {
    getStorage().setItem(MONEY_KEY, JSON.stringify(money));
  } catch {}
}
