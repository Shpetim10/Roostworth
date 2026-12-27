// What the map draws, worked out from the answer of /predict-grid. No drawing here.
import { cellToBoundary } from "h3-js";

import { type Pin, pinSchema } from "./flat";
import type { Grid } from "./prediction";

/** Colours on the map, from low to high. */
export const BANDS = 5;

const { lat, lng } = pinSchema.shape;

/** The drawn map as [west, south, east, north]. Pins outside it are refused. */
export const DRAWN_MAP = [lng.minValue!, lat.minValue!, lng.maxValue!, lat.maxValue!] as const;

/** Splits values into groups of equal size, 0 for the lowest. Equal values share a group. */
export function bands(values: number[]): number[] {
  const sorted = values.toSorted((a, b) => a - b);
  const tops = Array.from(
    { length: BANDS - 1 },
    (_, group) => sorted[Math.ceil((sorted.length * (group + 1)) / BANDS) - 1],
  );
  return values.map((value) => tops.filter((top) => value > top).length);
}

/** The hexagons, each with the `band` of its likely yearly income. */
export function hexagons(cells: Grid["cells"]) {
  const band = bands(cells.map((cell) => cell.income.likely));
  return {
    type: "FeatureCollection" as const,
    features: cells.map(({ cell }, index) => ({
      type: "Feature" as const,
      properties: { band: band[index] },
      geometry: { type: "Polygon" as const, coordinates: [cellToBoundary(cell, true)] },
    })),
  };
}

export function dots(flats: Pin[]) {
  return {
    type: "FeatureCollection" as const,
    features: flats.map((flat) => ({
      type: "Feature" as const,
      properties: {},
      geometry: { type: "Point" as const, coordinates: [flat.lng, flat.lat] },
    })),
  };
}
