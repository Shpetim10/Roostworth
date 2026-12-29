import { readFileSync } from "node:fs";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { afterEach, expect, test, vi } from "vitest";

import manifest from "../public/map/detail/manifest.json";
import { detailLoader, visibleDetailTiles } from "./map-detail";
import { mapLayers } from "./map-style";

afterEach(() => vi.unstubAllGlobals());

test("style validates with local fonts, branded selection and labels above prediction fills", () => {
  const layers = mapLayers(() => "#681F35");
  const empty = { type: "geojson" as const, data: { type: "FeatureCollection" as const, features: [] } };
  const sources = Object.fromEntries(
    ["roads", "parks", "water", "cells", "flats", "labels", "road-labels", "detail"].map((name) => [
      name,
      empty,
    ]),
  );
  expect(
    validateStyleMin({ version: 8, "font-faces": { Geist: "/map/Geist-Regular.woff2" }, sources, layers }),
  ).toEqual([]);
  const cells = layers.findIndex(({ id }) => id === "cells");
  expect(layers.filter(({ type }) => type === "symbol").every((layer) => layers.indexOf(layer) > cells)).toBe(
    true,
  );
  expect(layers.find(({ id }) => id === "selected-cell")).toMatchObject({ paint: { "line-width": 2 } });
  expect(layers.find(({ id }) => id === "buildings")).toMatchObject({ minzoom: 17, source: "detail" });
  expect(layers.find(({ id }) => id === "detail-residential-roads")).toMatchObject({ minzoom: 15 });
});

test("details load only at detailed zoom and only where the viewport intersects local coverage", () => {
  const bounds: [number, number, number, number] = [19.8171, 41.323, 19.818, 41.324];
  expect(visibleDetailTiles(bounds, 13.99)).toEqual([]);
  const tiles = visibleDetailTiles(bounds, 17);
  expect(tiles.length).toBeGreaterThan(0);
  expect(tiles.length).toBeLessThan(manifest.tiles.length);
  expect(visibleDetailTiles([0, 0, 1, 1], 19)).toEqual([]);
});

test("local detail cache avoids repeated requests; a failed request remains retryable", async () => {
  const bounds: [number, number, number, number] = [19.8171, 41.323, 19.818, 41.324];
  const data = { type: "FeatureCollection", features: [] };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValue({ ok: true, json: async () => data });
  vi.stubGlobal("fetch", fetcher);
  const load = detailLoader();
  const signal = new AbortController().signal;
  await expect(load(bounds, 17, signal)).rejects.toThrow("Local geographic detail unavailable");
  await expect(load(bounds, 17, signal)).resolves.toEqual(data);
  const calls = fetcher.mock.calls.length;
  await load(bounds, 18, signal);
  expect(fetcher).toHaveBeenCalledTimes(calls);
});

test("obsolete requests are aborted instead of returning stale geographic detail", async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(detailLoader()([0, 0, 1, 1], 17, controller.signal)).rejects.toThrow();
});

test("display files respect the existing 3 MB per-file budget and contain genuine exported detail", () => {
  for (const name of [...manifest.tiles.map(({ file }) => file), "labels.geojson", "road-labels.geojson"]) {
    const file = readFileSync(new URL(`../public/map/detail/${name}`, import.meta.url), "utf8");
    expect(Buffer.byteLength(file)).toBeLessThan(3_000_000);
    const value = JSON.parse(file) as { type: string; features: unknown[] };
    expect(value.type).toBe("FeatureCollection");
    expect(value.features.length).toBeGreaterThan(0);
  }
  expect(manifest.counts.building).toBeGreaterThan(0);
  expect(manifest.missingLayers).toEqual([]);
});
