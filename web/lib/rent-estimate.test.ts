import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";

import {
  fetchRentEstimate,
  RENT_FEATURE_GROUPS,
  RENT_FEATURE_LABELS,
  RENT_OPPOSITES,
  rentAnswerSchema,
  rentRequestSchema,
  rentSizeSchema,
  rentType,
  toggleRentFeature,
  type RentAnswer,
  type RentRequest,
} from "./rent-estimate";

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const example: RentAnswer = read("../../api/examples/rent-estimate.json");
const request: RentRequest = { type: "2+1", m2: null, pin: { lat: 41.327, lng: 19.819 }, features: [] };

afterEach(() => vi.unstubAllGlobals());

test.each([
  [0, "studio"],
  [1, "1+1"],
  [2, "2+1"],
  [3, "3+1"],
  [4, null],
  [6, null],
  [-1, null],
  [1.5, null],
])("maps %s bedrooms to %s without inventing a supported type", (bedrooms, expected) => {
  expect(rentType(bedrooms as number)).toBe(expected);
});

test.each([null, 10, 10.5, 500])("accepts optional or valid size %s", (value) => {
  expect(rentSizeSchema.safeParse(value).success).toBe(true);
});
test.each([0, 9.99, 500.01, -1, NaN, Infinity, "80", undefined])("rejects invalid size %s", (value) => {
  expect(rentSizeSchema.safeParse(value).success).toBe(false);
});

test("all and only the reference features are grouped once, with labels", () => {
  const reference = read("../../data/reference/rent_adjustments.json");
  const features = RENT_FEATURE_GROUPS.flatMap((group) => [...group.features]);
  expect([...features].sort()).toEqual(Object.keys(reference.features).sort());
  expect(new Set(features).size).toBe(15);
  expect(Object.keys(RENT_FEATURE_LABELS).sort()).toEqual([...features].sort());
  // Schema agreement is checked against the saved API contract, not a new source of rules.
  const contract = read("../../api/openapi.json");
  expect([...features].sort()).toEqual(
    [...contract.components.schemas.RentRequest.properties.features.items.enum].sort(),
  );
});

test.each(RENT_OPPOSITES)("opposites %s and %s replace one another and fail combined validation", (a, b) => {
  expect(toggleRentFeature([a, "own_parking"], b, true)).toEqual(["own_parking", b]);
  expect(toggleRentFeature([b], a, true)).toEqual([a]);
  expect(rentRequestSchema.safeParse({ ...request, features: [a, b] }).success).toBe(false);
});
test("unrelated features remain allowed; duplicates, unknown fields, missing pin are rejected", () => {
  expect(
    rentRequestSchema.safeParse({ ...request, features: ["unfurnished", "newly_renovated"] }).success,
  ).toBe(true);
  expect(toggleRentFeature(["unfurnished"], "unfurnished", false)).toEqual([]);
  expect(toggleRentFeature(["own_parking"], "own_parking", true)).toEqual(["own_parking"]);
  for (const value of [
    { ...request, features: ["good_view", "good_view"] },
    { ...request, features: ["invented"] },
    { ...request, ownRent: 600 },
    { ...request, pin: null },
    { ...request, pin: { lat: 0, lng: 0 } },
  ])
    expect(rentRequestSchema.safeParse(value).success).toBe(false);
});

test("posts only the public rent contract through the existing proxy, preserving all response values", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(example));
  vi.stubGlobal("fetch", fetch);
  const signal = new AbortController().signal;
  expect(await fetchRentEstimate(request, signal)).toEqual(example);
  expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/rent-estimate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal,
    cache: "no-store",
  });
  expect(Object.keys(JSON.parse(fetch.mock.calls[0][1].body)).sort()).toEqual([
    "features",
    "m2",
    "pin",
    "type",
  ]);
});

test.each([
  { ...example, rent: { low: 100, likely: 50, high: 200 } },
  { ...example, rent: { low: -1, likely: 50, high: 200 } },
  { ...example, steps: [] },
  { ...example, steps: [{ label: "test", factor: 0, rent: 100 }] },
  { ...example, other_clusters: [{ cluster: "A", zones: [], rent: example.rent }] },
  { ...example, cluster: "F" },
  { ...example, example: undefined },
  { ...example, data_date: "not-a-date" },
])("rejects malformed response instead of displaying invented results", async (value) => {
  expect(rentAnswerSchema.safeParse(value).success).toBe(false);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(value)));
  await expect(fetchRentEstimate(request, new AbortController().signal)).rejects.toThrow();
});

test.each([
  [422, "no_estimate", "No reference estimate"],
  [503, "service_unavailable", "unavailable"],
  [422, "validation_error", "unavailable"],
])("handles HTTP %s safely", async (status, code, message) => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json({ code, message: "private internal detail" }, { status: status as number }),
      ),
  );
  await expect(fetchRentEstimate(request, new AbortController().signal)).rejects.toThrow(message as string);
});
test("rejects invalid requests before network access and propagates cancellation", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(fetchRentEstimate({ ...request, m2: 501 }, new AbortController().signal)).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  const controller = new AbortController();
  controller.abort();
  fetch.mockRejectedValue(controller.signal.reason);
  await expect(fetchRentEstimate(request, controller.signal)).rejects.toThrow();
});
