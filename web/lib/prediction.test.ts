import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";

import type { components } from "./api-types";
import { DEFAULT_FLAT } from "./flat";
import { fetchGrid, fetchPrediction, fetchSeason, fetchSegment, fetchSimilar } from "./prediction";

const example: components["schemas"]["PredictAnswer"] = JSON.parse(
  readFileSync(new URL("../../api/examples/predict.json", import.meta.url), "utf8"),
);
const grid: components["schemas"]["GridAnswer"] = JSON.parse(
  readFileSync(new URL("../../api/examples/predict-grid.json", import.meta.url), "utf8"),
);
const similar: components["schemas"]["SimilarAnswer"] = JSON.parse(
  readFileSync(new URL("../../api/examples/similar.json", import.meta.url), "utf8"),
);
const season: components["schemas"]["SeasonAnswer"] = JSON.parse(
  readFileSync(new URL("../../api/examples/season.json", import.meta.url), "utf8"),
);
const segment: components["schemas"]["SegmentAnswer"] = JSON.parse(
  readFileSync(new URL("../../api/examples/segment.json", import.meta.url), "utf8"),
);
const body = JSON.stringify({ flat: DEFAULT_FLAT, pin: { lat: 41.327, lng: 19.819 } });

afterEach(() => vi.unstubAllGlobals());

test("posts only FlatAtPin to the existing proxy and reads the official example", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(example));
  vi.stubGlobal("fetch", fetch);
  const signal = new AbortController().signal;
  const result = await fetchPrediction(body, signal);
  expect(fetch).toHaveBeenCalledExactlyOnceWith("/api/predict", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    signal,
    cache: "no-store",
  });
  expect(Object.keys(JSON.parse(body)).sort()).toEqual(["flat", "pin"]);
  expect(result).toMatchObject({ example: true, rate: example.rate, income: example.income });
});

test("rejects service failure without reflecting server messages or private data", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ message: "internal detail" }, { status: 503 })),
  );
  await expect(fetchPrediction(body, new AbortController().signal)).rejects.toThrow("Prediction unavailable");
});

test.each([
  { ...example, example: undefined },
  { ...example, income: { low: 100, likely: 50, high: 200 } },
  { ...example, nights: { low: 0, likely: 1.1, high: 1.2 } },
  { ...example, rate: { low: -1, likely: 55, high: 63 } },
])("rejects malformed used response fields instead of displaying predictions", async (value) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(value)));
  await expect(fetchPrediction(body, new AbortController().signal)).rejects.toThrow();
});

test("propagates cancellation so obsolete requests cannot complete normally", async () => {
  const controller = new AbortController();
  controller.abort();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(controller.signal.reason));
  await expect(fetchPrediction(body, controller.signal)).rejects.toThrow();
});

test("asks for the map with the flat only and reads the official example", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(grid));
  vi.stubGlobal("fetch", fetch);
  const result = await fetchGrid(DEFAULT_FLAT, new AbortController().signal);
  expect(fetch.mock.calls[0][0]).toBe("/api/predict-grid");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ flat: DEFAULT_FLAT });
  expect(result.example).toBe(true);
  expect(result.cells).toHaveLength(grid.cells.length);
  expect(result.flats).toEqual(grid.flats);
  for (const [index, cell] of result.cells.entries()) {
    expect(cell.evidence).toBe(grid.cells[index].evidence);
    expect(cell.typical_error).toBe(grid.cells[index].typical_error);
    expect(cell.distance_zone).toBe(grid.cells[index].distance_zone);
  }
});

test.each([
  ["no cells", { ...grid, cells: [] }],
  ["missing evidence", { ...grid, cells: [{ ...grid.cells[0], evidence: undefined }] }],
  ["fractional evidence", { ...grid, cells: [{ ...grid.cells[0], evidence: 1.5 }] }],
  ["negative error", { ...grid, cells: [{ ...grid.cells[0], typical_error: -0.1 }] }],
  ["an unknown zone", { ...grid, cells: [{ ...grid.cells[0], distance_zone: "unknown" }] }],
  ["a cell that is not H3 resolution 8", { ...grid, cells: [{ ...grid.cells[0], cell: "tirana" }] }],
  [
    "an income out of order",
    { ...grid, cells: [{ ...grid.cells[0], income: { low: 3, likely: 2, high: 1 } }] },
  ],
  ["a summer outside its range", { ...grid, usual_summer: { ...grid.usual_summer, share: 0.9 } }],
  ["a dot outside the drawn map", { ...grid, flats: [{ lat: 0, lng: 0 }] }],
  ["no word on example data", { ...grid, example: undefined }],
])("refuses a map answer with %s", async (_, answer) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(answer)));
  await expect(fetchGrid(DEFAULT_FLAT, new AbortController().signal)).rejects.toThrow();
});

test("a failed map request is an error, not an empty map", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({}, { status: 503 })));
  await expect(fetchGrid(DEFAULT_FLAT, new AbortController().signal)).rejects.toThrow();
});

test("asks for similar flats with the flat and pin only, and reads the official example", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(similar));
  vi.stubGlobal("fetch", fetch);
  const pin = { lat: 41.327, lng: 19.819 };
  const result = await fetchSimilar(DEFAULT_FLAT, pin, new AbortController().signal);
  expect(fetch.mock.calls[0][0]).toBe("/api/similar");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ flat: DEFAULT_FLAT, pin });
  expect(result).toEqual({ example: true, flats: similar.flats });
});

test.each([{ flats: [] }, { flats: [{ ...similar.flats[0], nights: 1.2 }] }])(
  "rejects malformed similar flats",
  async (change) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ...similar, ...change })));
    const pin = { lat: 41.327, lng: 19.819 };
    await expect(fetchSimilar(DEFAULT_FLAT, pin, new AbortController().signal)).rejects.toThrow();
  },
);

test("asks for the group with the flat, the pin and the predicted price only", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(segment));
  vi.stubGlobal("fetch", fetch);
  const pin = { lat: 41.327, lng: 19.819 };
  const result = await fetchSegment(DEFAULT_FLAT, pin, 55.4, new AbortController().signal);
  expect(fetch.mock.calls[0][0]).toBe("/api/segment");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ flat: DEFAULT_FLAT, pin, rate: 55.4 });
  expect(result).toMatchObject({ example: true, name: segment.name, typical_rate: segment.typical_rate });
});

test("a group may have no known stay, but needs a name", async () => {
  const ask = (change: object) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ...segment, ...change })));
    return fetchSegment(DEFAULT_FLAT, { lat: 41.327, lng: 19.819 }, 55, new AbortController().signal);
  };
  expect((await ask({ typical_stay: null })).typical_stay).toBeNull();
  await expect(ask({ name: "" })).rejects.toThrow();
  await expect(ask({ typical_stay: 0 })).rejects.toThrow();
});

test("the year needs its usual summer", async () => {
  const pin = { lat: 41.327, lng: 19.819 };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(season)));
  const result = await fetchSeason(DEFAULT_FLAT, pin, new AbortController().signal);
  expect(result.usual_summer).toEqual(season.usual_summer);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ...season, usual_summer: undefined })));
  await expect(fetchSeason(DEFAULT_FLAT, pin, new AbortController().signal)).rejects.toThrow();
});
