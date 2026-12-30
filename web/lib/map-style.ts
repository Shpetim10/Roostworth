import type { LayerSpecification } from "maplibre-gl";

import { COLOURS } from "./map";
import { CELL_OPACITY } from "./map-view";

export const MAIN_ROADS = ["trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link"];
const WATER_LINES = ["canal", "river", "stream"];

/** Display only: classifications and prediction geometry remain in map.ts. */
export function mapLayers(colour: (name: string) => string): LayerSpecification[] {
  const main = ["in", ["get", "type"], ["literal", MAIN_ROADS]];
  const road = ["==", ["get", "kind"], "road"];
  const waterLine = ["in", ["get", "type"], ["literal", WATER_LINES]];
  const textPaint = {
    "text-color": colour("map-label"),
    "text-halo-color": colour("map-label-halo"),
    "text-halo-width": 1.5,
    "text-halo-blur": 0.4,
  };
  const textLayout = {
    "text-field": ["get", "name"],
    "text-font": ["Geist"],
    "text-allow-overlap": false,
    "text-ignore-placement": false,
  };
  return [
    { id: "background", type: "background", paint: { "background-color": colour("map-land") } },
    {
      id: "buildings",
      type: "fill",
      source: "detail",
      minzoom: 17,
      filter: ["==", ["get", "kind"], "building"],
      paint: {
        "fill-color": colour("map-building"),
        "fill-opacity": 0.9,
        "fill-outline-color": colour("map-building-edge"),
      },
    },
    {
      id: "cells",
      type: "fill",
      source: "cells",
      paint: {
        "fill-color": [
          "case",
          ["==", ["get", "comparison"], true],
          [
            "match",
            ["get", "colour"],
            ...Array.from({ length: 7 }, (_, n) => [n, colour(`map-rental-${n + 1}`)]).flat(),
            colour("muted"),
          ],
          [
            "match",
            ["get", "colour"],
            ...Array.from({ length: COLOURS }, (_, n) => [n, colour(`map-${n + 1}`)]).flat(),
            colour("muted"),
          ],
        ],
        "fill-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          11,
          [
            "case",
            ["all", ["==", ["get", "comparison"], true], ["==", ["get", "colour"], null]],
            0,
            CELL_OPACITY,
          ],
          14,
          ["case", ["all", ["==", ["get", "comparison"], true], ["==", ["get", "colour"], null]], 0, 0.38],
          16,
          ["case", ["all", ["==", ["get", "comparison"], true], ["==", ["get", "colour"], null]], 0, 0.23],
          19,
          ["case", ["all", ["==", ["get", "comparison"], true], ["==", ["get", "colour"], null]], 0, 0.12],
        ],
      },
    },
    {
      id: "hatching",
      type: "fill",
      source: "cells",
      filter: ["get", "hatched"],
      paint: {
        "fill-pattern": "hatch-low",
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0.09, 19, 0.025],
      },
    },
    // Keep water and green spaces recognizable rather than tinting them burgundy.
    {
      id: "parks",
      type: "fill",
      source: "parks",
      paint: { "fill-color": colour("map-park"), "fill-opacity": 0.75 },
    },
    {
      id: "water",
      type: "fill",
      source: "water",
      filter: ["!", waterLine],
      paint: { "fill-color": colour("map-water"), "fill-opacity": 0.9 },
    },
    {
      id: "rivers",
      type: "line",
      source: "water",
      filter: waterLine,
      paint: { "line-color": colour("map-water"), "line-width": 2 },
    },
    {
      id: "detail-parks",
      type: "fill",
      source: "detail",
      minzoom: 14,
      filter: ["==", ["get", "kind"], "park"],
      paint: { "fill-color": colour("map-park"), "fill-opacity": 0.75 },
    },
    {
      id: "detail-water",
      type: "fill",
      source: "detail",
      minzoom: 14,
      filter: ["all", ["==", ["get", "kind"], "water"], ["!", waterLine]],
      paint: { "fill-color": colour("map-water"), "fill-opacity": 0.9 },
    },
    {
      id: "detail-rivers",
      type: "line",
      source: "detail",
      minzoom: 14,
      filter: ["all", ["==", ["get", "kind"], "water"], waterLine],
      paint: {
        "line-color": colour("map-water"),
        "line-width": ["interpolate", ["linear"], ["zoom"], 14, 2.5, 19, 9],
      },
    },
    {
      id: "cell-borders",
      type: "line",
      source: "cells",
      paint: { "line-color": colour("map-border"), "line-width": 0.5, "line-opacity": 0.25 },
    },
    {
      id: "small-roads",
      type: "line",
      source: "roads",
      minzoom: 12,
      filter: ["!", main],
      paint: {
        "line-color": colour("map-road"),
        "line-opacity": 0.65,
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.35, 14, 0.8],
      },
    },
    {
      id: "road-casing",
      type: "line",
      source: "roads",
      filter: main,
      paint: {
        "line-color": colour("map-road-casing"),
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2, 14, 4],
      },
    },
    {
      id: "main-roads",
      type: "line",
      source: "roads",
      filter: main,
      paint: {
        "line-color": colour("map-main-road"),
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.9, 14, 2],
      },
    },
    {
      id: "detail-road-casing",
      type: "line",
      source: "detail",
      minzoom: 14,
      filter: ["all", road, main],
      paint: {
        "line-color": colour("map-road-casing"),
        "line-width": ["interpolate", ["linear"], ["zoom"], 14, 4, 19, 18],
      },
    },
    {
      id: "detail-main-roads",
      type: "line",
      source: "detail",
      minzoom: 14,
      filter: ["all", road, main],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": colour("map-main-road"),
        "line-width": ["interpolate", ["linear"], ["zoom"], 14, 2, 19, 14],
      },
    },
    {
      id: "detail-secondary-roads",
      type: "line",
      source: "detail",
      minzoom: 14,
      filter: [
        "all",
        road,
        ["in", ["get", "type"], ["literal", ["tertiary", "tertiary_link", "unclassified"]]],
      ],
      paint: {
        "line-color": colour("map-road"),
        "line-width": ["interpolate", ["linear"], ["zoom"], 14, 1, 19, 10],
      },
    },
    {
      id: "detail-residential-roads",
      type: "line",
      source: "detail",
      minzoom: 15,
      filter: [
        "all",
        road,
        ["in", ["get", "type"], ["literal", ["residential", "living_street", "service", "pedestrian"]]],
      ],
      paint: {
        "line-color": colour("map-road"),
        "line-width": ["interpolate", ["linear"], ["zoom"], 15, 0.8, 19, 7],
      },
    },
    {
      id: "detail-paths",
      type: "line",
      source: "detail",
      minzoom: 16,
      filter: [
        "all",
        road,
        [
          "!",
          [
            "in",
            ["get", "type"],
            [
              "literal",
              [
                ...MAIN_ROADS,
                "tertiary",
                "tertiary_link",
                "unclassified",
                "residential",
                "living_street",
                "service",
                "pedestrian",
              ],
            ],
          ],
        ],
      ],
      paint: {
        "line-color": colour("map-path"),
        "line-dasharray": [2, 2],
        "line-width": ["interpolate", ["linear"], ["zoom"], 16, 0.7, 19, 2],
      },
    },
    {
      id: "hover-cell",
      type: "line",
      source: "cells",
      filter: ["==", ["get", "cell"], ""],
      paint: { "line-color": colour("map-selection"), "line-width": 1, "line-opacity": 0.65 },
    },
    {
      id: "selected-halo",
      type: "line",
      source: "cells",
      filter: ["==", ["get", "cell"], ""],
      paint: { "line-color": colour("map-selection-halo"), "line-width": 3.5, "line-opacity": 0.6 },
    },
    {
      id: "selected-cell",
      type: "line",
      source: "cells",
      filter: ["==", ["get", "cell"], ""],
      paint: { "line-color": colour("map-selection"), "line-width": 2 },
    },
    {
      id: "flats",
      type: "circle",
      source: "flats",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 1, 19, 2.2],
        "circle-color": colour("map-dot"),
        "circle-stroke-color": colour("map-land"),
        "circle-stroke-width": 0.5,
        "circle-opacity": 0.75,
      },
    },
    ...[11, 13, 14, 16, 17].map((minzoom) => ({
      id: `geographic-labels-${minzoom}`,
      type: "symbol" as const,
      source: "labels",
      minzoom,
      filter: ["==", ["get", "minzoom"], minzoom],
      layout: {
        ...textLayout,
        "text-size": ["case", ["==", ["get", "kind"], "place"], 13, 11],
        "symbol-sort-key": ["get", "rank"],
        "text-padding": 14,
        "text-max-width": 10,
        "text-variable-anchor": ["center", "top", "bottom"],
      },
      paint: textPaint,
    })),
    {
      id: "main-road-labels",
      maxzoom: 14,
      type: "symbol",
      source: "road-labels",
      minzoom: 12,
      layout: {
        ...textLayout,
        "symbol-placement": "line",
        "symbol-spacing": 350,
        "text-size": 10.5,
        "text-max-angle": 35,
        "text-padding": 8,
      },
      paint: textPaint,
    },
    ...[
      { minzoom: 14, types: [...MAIN_ROADS, "tertiary", "tertiary_link", "unclassified"] },
      { minzoom: 15, types: ["residential", "living_street", "service", "pedestrian"] },
      {
        minzoom: 16,
        types: [
          "footway",
          "path",
          "steps",
          "cycleway",
          "track",
          "track_grade1",
          "track_grade2",
          "track_grade3",
          "track_grade4",
          "track_grade5",
        ],
      },
    ].map(({ minzoom, types }) => ({
      id: `street-labels-${minzoom}`,
      type: "symbol" as const,
      source: "detail",
      minzoom,
      filter: ["all", road, ["has", "name"], ["in", ["get", "type"], ["literal", types]]],
      layout: {
        ...textLayout,
        "symbol-placement": "line",
        "symbol-spacing": 300,
        "text-size": ["interpolate", ["linear"], ["zoom"], 14, 10.5, 19, 12.5],
        "symbol-sort-key": ["case", main, 0, 1],
        "text-max-angle": 35,
        "text-padding": 8,
      },
      paint: textPaint,
    })),
  ] as LayerSpecification[];
}
