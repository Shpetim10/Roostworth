import type { FeatureCollection } from "geojson";

import manifest from "../public/map/detail/manifest.json";

/** Display assets only; never use these tiles to choose H3 cells or validate a pin. */
export function visibleDetailTiles(bounds: [number, number, number, number], zoom: number) {
  if (zoom < 14) return [];
  const [west, south, east, north] = bounds;
  return manifest.tiles.filter(({ bounds: [w, s, e, n] }) => w < east && e > west && s < north && n > south);
}

/** Cache belongs to a mounted map; panning does not repeatedly download the same offline asset. */
export function detailLoader() {
  const cache = new Map<string, FeatureCollection>();
  let previous: { key: string; data: FeatureCollection } | undefined;
  return async (bounds: [number, number, number, number], zoom: number, signal: AbortSignal) => {
    signal.throwIfAborted();
    const tiles = visibleDetailTiles(bounds, zoom);
    const key = tiles.map(({ file }) => file).join("|");
    if (previous?.key === key) return previous.data;
    const data = await Promise.all(
      tiles.map(async ({ file }) => {
        const cached = cache.get(file);
        if (cached) return cached;
        const response = await fetch(`/map/detail/${file}`, { signal });
        if (!response.ok) throw new Error("Local geographic detail unavailable");
        const value: FeatureCollection = await response.json();
        signal.throwIfAborted();
        cache.set(file, value);
        return value;
      }),
    );
    signal.throwIfAborted();
    const combined = {
      type: "FeatureCollection" as const,
      features: data.flatMap(({ features }) => features),
    };
    previous = { key, data: combined };
    return combined;
  };
}
