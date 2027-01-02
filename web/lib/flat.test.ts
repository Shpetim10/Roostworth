import { describe, expect, expectTypeOf, test } from "vitest";
import { z } from "zod";

import openapi from "../../api/openapi.json";
import {
  AMENITIES,
  DEFAULT_FLAT,
  type Flat,
  flatSchema,
  loadMoney,
  type Money,
  MONEY_KEY,
  NO_MONEY,
  type Pin,
  pinSchema,
  type Place,
  placeToQuery,
  queryToPlace,
  readShareLink,
  saveMoney,
  shareLink,
} from "./flat";

// Every field differs from its default. professional_management never travels, the app always sends it empty.
const FLAT: Flat = {
  bedrooms: 0,
  guests: 3,
  beds: 1,
  baths: 1.5,
  amenities: ["elevator", "patio_or_balcony"],
  min_nights: 3,
  professional_management: null,
  cleaning_fee: 12.5,
};
const PIN: Pin = { lat: 41.3275, lng: 19.8187 };
const PLACE: Place = { flat: FLAT, pin: PIN };
const MONEY: Money = { purchasePrice: 123456, yearlyCosts: 3210.5, ownerCosts: 321, ownRent: 987 };

function fakeStorage(saved: Record<string, string> = {}) {
  return {
    saved,
    getItem: (key: string) => saved[key] ?? null,
    setItem: (key: string, value: string) => void (saved[key] = value),
  };
}

describe("the schema matches the API", () => {
  test("types", () => {
    expectTypeOf<z.infer<typeof flatSchema>>().toEqualTypeOf<Flat>();
    expectTypeOf<z.infer<typeof pinSchema>>().toEqualTypeOf<Pin>();
  });

  // Only what limits a value, without titles and descriptions. "Boolean or empty" has two spellings.
  function limits(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(limits);
    if (typeof value !== "object" || value === null) return value;
    if ("type" in value && Array.isArray(value.type)) return { anyOf: value.type.map((type) => ({ type })) };
    const entries = Object.entries(value).filter(
      ([key]) => !["$schema", "title", "description"].includes(key),
    );
    return Object.fromEntries(entries.map(([key, entry]) => [key, limits(entry)]));
  }

  test("limits", () => {
    expect(limits(z.toJSONSchema(flatSchema))).toEqual(limits(openapi.components.schemas.Flat));
    expect(limits(z.toJSONSchema(pinSchema))).toEqual(limits(openapi.components.schemas.Pin));
  });

  test("the default flat is valid", () => {
    expect(flatSchema.parse(DEFAULT_FLAT)).toEqual(DEFAULT_FLAT);
  });
});

describe("the address", () => {
  test("every field survives a round trip", () => {
    expect(queryToPlace(placeToQuery(PLACE))).toEqual(PLACE);
    for (const name of Object.keys(DEFAULT_FLAT) as (keyof Flat)[]) {
      if (name !== "professional_management") expect(FLAT[name], name).not.toEqual(DEFAULT_FLAT[name]);
    }
  });

  test("so do no amenities, all amenities, zero and no pin", () => {
    for (const amenities of [[], [...AMENITIES]]) {
      const place = { flat: { ...FLAT, amenities, cleaning_fee: 0 }, pin: null };
      expect(queryToPlace(placeToQuery(place))).toEqual(place);
    }
  });

  test("a field left empty stays empty, a missing one gets its default", () => {
    const place = { flat: { ...FLAT, min_nights: null, cleaning_fee: null }, pin: PIN };
    expect(queryToPlace(placeToQuery(place))).toEqual(place);
    expect(readShareLink(new URL(shareLink("http://localhost:3000/card", place, MONEY)).hash)?.place).toEqual(
      place,
    );

    const params = new URLSearchParams(placeToQuery(place));
    params.delete("min_nights");
    params.delete("cleaning_fee");
    const { min_nights, cleaning_fee } = DEFAULT_FLAT;
    expect(queryToPlace(params.toString()).flat).toEqual({ ...FLAT, min_nights, cleaning_fee });
  });

  test("an empty address is the default flat without a pin", () => {
    expect(queryToPlace("")).toEqual({ flat: DEFAULT_FLAT, pin: null });
  });

  test.each([
    ["bedrooms", "7"],
    ["bedrooms", "-1"],
    ["bedrooms", "1.5"],
    ["bedrooms", ""],
    ["bedrooms", " "],
    ["guests", "0"],
    ["guests", "many"],
    ["beds", "NaN"],
    ["beds", "17"],
    ["baths", "1.3"],
    ["baths", "Infinity"],
    ["amenities", "wifi sauna"],
    ["amenities", "wifi wifi"],
    ["min_nights", "31"],
    ["cleaning_fee", "201"],
  ])("a broken field gets its default and the others stay: %s=%s", (name, value) => {
    const params = new URLSearchParams(placeToQuery(PLACE));
    params.set(name, value);
    const flat = { ...FLAT, [name]: DEFAULT_FLAT[name as keyof Flat] };
    expect(queryToPlace(params.toString())).toEqual({ flat, pin: PIN });
  });

  test.each(["lat=41.3275", "lat=41.3275&lng=", "lat=48.85&lng=2.35", "lat=a&lng=b"])(
    "a broken pin is no pin: %s",
    (query) => expect(queryToPlace(query).pin).toBeNull(),
  );

  test("nonsense does not fail", () => {
    expect(queryToPlace("%E0%A4%A&&==&?#")).toEqual({ flat: DEFAULT_FLAT, pin: null });
  });
});

describe("the share link", () => {
  const link = shareLink("http://localhost:3000/card", PLACE, MONEY);

  test("every field survives a round trip", () => {
    expect(readShareLink(new URL(link).hash)).toEqual({ place: PLACE, money: MONEY });
  });

  test("amounts that were not entered stay empty, and zero stays zero", () => {
    const money = { ...NO_MONEY, yearlyCosts: 0 };
    const { hash } = new URL(shareLink("http://localhost:3000/card", PLACE, money));
    expect(readShareLink(hash)).toEqual({ place: PLACE, money });
  });

  test("an estimated rent keeps its source and its range", () => {
    for (const source of ["reference", "example-reference"] as const) {
      for (const range of [{ low: 480.5, likely: MONEY.ownRent!, high: 2000 }, null]) {
        const rent = { source, range };
        const { hash } = new URL(shareLink("http://localhost:3000/card", PLACE, MONEY, rent));
        expect(readShareLink(hash)).toEqual({ place: PLACE, money: MONEY, rent });
      }
    }
  });

  test("a typed rent is never called an estimate", () => {
    expect(link).not.toContain("rentSource");
    // Without a rent there is nothing to call an estimate.
    const rent = { source: "reference", range: null } as const;
    const empty = shareLink("http://localhost:3000/card", PLACE, { ...MONEY, ownRent: null }, rent);
    expect(readShareLink(new URL(empty).hash)?.rent).toBeUndefined();
    expect(readShareLink(`${new URL(link).hash}&rentSource=bank`)?.rent).toBeUndefined();
  });

  test.each(["&rentLow=900000&rentHigh=990000", "&rentLow=-5&rentHigh=990000", "&rentLow=1", "&rentLow=a"])(
    "a broken range is left out and the estimate stays: %s",
    (range) => {
      const shared = readShareLink(`${new URL(link).hash}&rentSource=reference${range}`);
      expect(shared?.money).toEqual(MONEY);
      expect(shared?.rent).toEqual({ source: "reference", range: null });
    },
  );

  test("nothing is after the question mark", () => {
    const { pathname, search } = new URL(link);
    expect([pathname, search]).toEqual(["/card", ""]);
  });

  test("money in it never reaches the address of a screen", () => {
    const shared = readShareLink(new URL(link).hash);
    const query = placeToQuery(shared!.place);
    for (const [name, value] of Object.entries(MONEY)) {
      expect(query).not.toContain(name);
      expect(query).not.toContain(String(value));
    }
  });

  test("a broken amount is empty and the others stay", () => {
    const broken = new URL(link).hash.replace("yearlyCosts=3210.5", "yearlyCosts=-5");
    expect(readShareLink(broken)?.money).toEqual({ ...MONEY, yearlyCosts: null });
  });

  test("other anchors are not share links", () => {
    expect(readShareLink("")).toBeNull();
    expect(readShareLink("#results")).toBeNull();
  });
});

describe("money in the browser", () => {
  test("every amount survives a round trip", () => {
    const storage = fakeStorage();
    saveMoney(MONEY, () => storage);
    expect(loadMoney(() => storage)).toEqual(MONEY);
  });

  test("nothing saved yet", () => {
    expect(loadMoney(() => fakeStorage())).toEqual(NO_MONEY);
  });

  test.each(["{", "null", "[]", '"text"', '{"purchasePrice":"a lot"}'])("broken content: %s", (text) => {
    expect(loadMoney(() => fakeStorage({ [MONEY_KEY]: text }))).toEqual(NO_MONEY);
  });

  test("a broken amount is empty and the others stay", () => {
    const text = JSON.stringify({ ...MONEY, ownRent: -1 });
    expect(loadMoney(() => fakeStorage({ [MONEY_KEY]: text }))).toEqual({ ...MONEY, ownRent: null });
  });

  test("no storage", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    const missing = () => undefined as unknown as Storage;
    const full = () => ({ ...fakeStorage(), setItem: blocked });
    for (const getStorage of [blocked, missing, full]) {
      expect(() => saveMoney(MONEY, getStorage)).not.toThrow();
      expect(loadMoney(getStorage)).toEqual(NO_MONEY);
    }
  });
});
