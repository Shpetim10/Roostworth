import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";

import type { components } from "./api-types";
import { DEFAULT_FLAT } from "./flat";
import { fetchPrediction } from "./prediction";

const example: components["schemas"]["PredictAnswer"] = JSON.parse(
  readFileSync(new URL("../../api/examples/predict.json", import.meta.url), "utf8"),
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
