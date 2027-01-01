// What the map draws, worked out from the answer of /predict-grid. No drawing here.
import { cellToBoundary } from "h3-js";

import { type Pin, pinSchema } from "./flat";
import { euro, percent } from "./format";
import type { Grid } from "./prediction";
import { mapRental, rentalColour, RENTAL_LEGEND, type MapMoney } from "./map-rental";

/** Colours on the map, from low to high. */
export const COLOURS = 5;

const { lat, lng } = pinSchema.shape;

/** The drawn map as [west, south, east, north]. Pins outside it are refused. */
export const DRAWN_MAP = [lng.minValue!, lat.minValue!, lng.maxValue!, lat.maxValue!] as const;

type Cell = Grid["cells"][number];

type Layer = {
  label: string;
  /** Completes "Colours: ..." */
  meaning: string;
  unit: string;
  value: (cell: Cell, money?: MapMoney) => number | null;
  /** Limits in the legend are multiples of this. */
  step: number;
  format: (value: number) => string;
  /** False for the rent, which comes from published rents and not from a model. */
  predicted: boolean;
};

/** What the colours can show, in the order of the buttons. */
export const LAYERS = {
  income: {
    label: "Yearly income",
    meaning: "the yearly income before tax and costs",
    unit: "EUR per year",
    value: (cell) => cell.income.likely,
    step: 100,
    format: (value) => euro(value),
    predicted: true,
  },
  rate: {
    label: "Price per night",
    meaning: "the price per booked night, without cleaning fee",
    unit: "EUR per night",
    value: (cell) => cell.rate.likely,
    step: 1,
    format: (value) => euro(value),
    predicted: true,
  },
  nights: {
    label: "Nights booked",
    meaning: "the share of nights that are booked",
    unit: "of the year",
    value: (cell) => cell.nights.likely,
    step: 0.01,
    format: (value) => percent(value),
    predicted: true,
  },
  rent: {
    label: "Long-term rent",
    meaning: "the typical monthly rent with a long-term tenant, from published asking rents",
    unit: "EUR per month",
    value: (cell) => cell.typical_rent,
    step: 10,
    format: (value) => euro(value),
    predicted: false,
  },
  comparison: {
    label: "Airbnb or long-term",
    meaning:
      "Airbnb annual net profit minus long-term annual net profit, using your costs and each area's reference rent",
    unit: "EUR per year",
    value: (cell, money?: MapMoney) => mapRental(cell, money).difference?.likely ?? null,
    step: 100,
    format: (value) => euro(value),
    predicted: true,
  },
} satisfies Record<string, Layer>;

export type LayerName = keyof typeof LAYERS;

/** The layers that have values. There is no rent estimate for large flats. */
export function layersOf(cells: Cell[], money?: MapMoney): LayerName[] {
  const names = Object.keys(LAYERS) as LayerName[];
  return names.filter((name) =>
    name === "comparison"
      ? cells.some((cell) => cell.typical_rent !== null) && money !== undefined
      : cells.some((cell) => LAYERS[name].value(cell) !== null),
  );
}

/**
 * Splits values into up to five groups of about equal size, at rounded limits. A limit belongs to the group
 * above it. If there are five different values or fewer, each gets a group of its own.
 */
export function groups(values: number[], step: number) {
  const round = (value: number) => Number((Math.round(value / step) * step).toFixed(2));
  const sorted = values.toSorted((a, b) => a - b);
  const different = [...new Set(sorted.map(round))];
  const single = different.length <= COLOURS;

  let limits: number[] = [];
  if (single) limits = different.slice(1);
  else
    for (let group = 1; group < COLOURS; group += 1) {
      const limit = round(sorted[Math.ceil((sorted.length * group) / COLOURS)]);
      const from = limits.at(-1) ?? -Infinity;
      // Rounding can leave a group empty. It is then left out.
      const filled = sorted.some((value) => value >= from && value < limit);
      if (filled && sorted[sorted.length - 1] >= limit) limits.push(limit);
    }

  /** Fewer than five groups still reach from the lowest colour to the highest. */
  const colour = (group: number) =>
    limits.length === 0 ? Math.floor(COLOURS / 2) : Math.round((group * (COLOURS - 1)) / limits.length);
  const groupOf = (value: number) =>
    limits.filter((limit) => (single ? round(value) : value) >= limit).length;

  return {
    colourOf: (value: number) => colour(groupOf(value)),
    legend: Array.from({ length: different.length === 0 ? 0 : limits.length + 1 }, (_, group) => ({
      colour: colour(group),
      /** The only value of the group, rounded. Null if the group has limits. */
      about: single ? different[group] : null,
      from: single || group === 0 ? null : limits[group - 1],
      below: single || group === limits.length ? null : limits[group],
    })),
  };
}

function groupsOf(cells: Cell[], name: LayerName) {
  const { value, step } = LAYERS[name];
  return groups(
    cells.map((cell) => value(cell)).filter((number) => number !== null),
    step,
  );
}

/** The colours of a layer in words, from low to high. */
export function legend(cells: Cell[], name: LayerName) {
  if (name === "comparison") return RENTAL_LEGEND;
  const { format } = LAYERS[name];
  return groupsOf(cells, name).legend.map(({ colour, about, from, below }) => {
    let text: string;
    if (about !== null) text = `about ${format(about)}`;
    else if (from === null) text = `under ${format(below!)}`;
    else if (below === null) text = `${format(from)} or more`;
    else text = `${format(from)} to ${format(below)}`;
    return { colour, text };
  });
}

/** The hexagons in the colours of one layer. Colour null means no value. */
export function hexagons(cells: Cell[], name: LayerName, money?: MapMoney) {
  const { value, predicted } = LAYERS[name];
  const colourOf = name === "comparison" ? rentalColour : groupsOf(cells, name).colourOf;
  return {
    type: "FeatureCollection" as const,
    features: cells.map((cell) => {
      const number = value(cell, money);
      return {
        type: "Feature" as const,
        properties: {
          cell: cell.cell,
          colour: number === null ? null : colourOf(number),
          comparison: name === "comparison",
          // Few Airbnb flats nearby say nothing about the rent.
          hatched: predicted && cell.uncertain,
        },
        geometry: { type: "Polygon" as const, coordinates: [cellToBoundary(cell.cell, true)] },
      };
    }),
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

/** Where to draw which numbers of a list that starts at 1. Flats at one rounded position share a marker. */
export function numberedPlaces(positions: Pin[]) {
  const places = new Map<string, Pin & { numbers: number[] }>();
  positions.forEach(({ lat, lng }, index) => {
    const key = `${lat},${lng}`;
    const place = places.get(key) ?? { lat, lng, numbers: [] };
    place.numbers.push(index + 1);
    places.set(key, place);
  });
  return [...places.values()];
}

/** The centre of Tirana, the same as in ml/features.py. */
export const SKANDERBEG_SQUARE: Pin = { lat: 41.3275, lng: 19.8187 };

/** The smallest [west, south, east, north] around all positions. */
export function around(positions: Pin[]): [number, number, number, number] {
  const lats = positions.map((position) => position.lat);
  const lngs = positions.map((position) => position.lng);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}
