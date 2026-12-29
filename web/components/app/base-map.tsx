import "maplibre-gl/dist/maplibre-gl.css";

import {
  type AddLayerObject,
  type LngLatBoundsLike,
  Map as MapLibre,
  setWorkerUrl,
  type SourceSpecification,
} from "maplibre-gl";

import { BASEMAP_BOUNDS, MAX_ZOOM, minimumMapZoom } from "@/lib/map-view";

// What every map of Tirana shares: the drawn background, the limits, the theme and the credit.

// The bundler moves MapLibre, so it can no longer find its own worker file.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const MAIN_ROADS = ["trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link"];
const LINES = ["canal", "river", "stream"];

/** MapLibre cannot read CSS variables itself. */
export const colour = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

/** Land, parks and water in the colours of the current theme. */
export const groundLayers = () =>
  [
    { id: "background", type: "background", paint: { "background-color": colour("map-land") } },
    {
      id: "parks",
      type: "fill",
      source: "parks",
      paint: { "fill-color": colour("map-park"), "fill-opacity": 0.8 },
    },
    {
      id: "water",
      type: "fill",
      source: "water",
      filter: ["!", ["in", ["get", "type"], ["literal", LINES]]],
      paint: { "fill-color": colour("map-water"), "fill-opacity": 0.9 },
    },
    {
      id: "rivers",
      type: "line",
      source: "water",
      filter: ["in", ["get", "type"], ["literal", LINES]],
      paint: {
        "line-color": colour("map-water"),
        "line-opacity": 0.9,
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1.2, 16, 3],
      },
    },
  ] as AddLayerObject[];

export const roadLayers = () =>
  [
    {
      id: "small-roads",
      type: "line",
      source: "roads",
      minzoom: 11.5,
      filter: ["!", ["in", ["get", "type"], ["literal", MAIN_ROADS]]],
      paint: {
        "line-color": colour("map-road"),
        "line-opacity": 0.65,
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.4, 16, 1.25],
      },
    },
    {
      id: "road-casing",
      type: "line",
      source: "roads",
      filter: ["in", ["get", "type"], ["literal", MAIN_ROADS]],
      paint: {
        "line-color": colour("map-land"),
        "line-opacity": 0.8,
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 2, 16, 5],
      },
    },
    {
      id: "main-roads",
      type: "line",
      source: "roads",
      filter: ["in", ["get", "type"], ["literal", MAIN_ROADS]],
      paint: {
        "line-color": colour("map-main-road"),
        "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.9, 16, 2.5],
      },
    },
  ] as AddLayerObject[];

type BaseMapOptions = {
  bounds: LngLatBoundsLike;
  padding: number;
  layers: AddLayerObject[];
  sources?: Record<string, SourceSpecification>;
};

/** Throws if the browser has no WebGL. */
export function createBaseMap(
  container: HTMLElement,
  { bounds, padding, layers, sources }: BaseMapOptions,
): MapLibre {
  const file = (name: string) => ({
    type: "geojson" as const,
    data: new URL(`/map/${name}.geojson`, window.location.origin).href,
  });

  const map = new MapLibre({
    container,
    style: {
      version: 8,
      sources: { roads: file("roads"), water: file("water"), parks: file("parks"), ...sources },
      layers: layers as never,
    },
    bounds,
    fitBoundsOptions: { padding },
    maxBounds: BASEMAP_BOUNDS,
    minZoom: minimumMapZoom(container.clientWidth, container.clientHeight),
    maxZoom: MAX_ZOOM,
    // A page that scrolls keeps scrolling over the map. Zooming takes Ctrl, Cmd or two fingers.
    cooperativeGestures: true,
    dragRotate: false,
    touchPitch: false,
    pitchWithRotate: false,
    // The credit is part of the page, in the colours of the theme.
    attributionControl: false,
    locale: { "Map.Title": "Map of Tirana" },
  });
  map.touchZoomRotate.disableRotation();
  return map;
}

/** Keeps the map filled when its container changes size. Returns what stops it. */
export function followSize(map: MapLibre, container: HTMLElement, resized?: () => void) {
  const observer = new ResizeObserver(() => {
    map.setMinZoom(minimumMapZoom(container.clientWidth, container.clientHeight));
    map.resize();
    resized?.();
  });
  observer.observe(container);
  return () => observer.disconnect();
}

/** Paints the layers again when the theme changes. Returns what stops it. */
export function followTheme(map: MapLibre, layers: () => AddLayerObject[], repainted?: () => void) {
  const repaint = () => {
    repainted?.();
    for (const layer of layers()) {
      if (!("paint" in layer)) continue;
      for (const [name, value] of Object.entries(layer.paint ?? {}))
        map.setPaintProperty(layer.id, name as "fill-color", value);
    }
  };
  // The theme is a class on <html>. Watching it is safer than useTheme, which changes before the class.
  const watcher = new MutationObserver(repaint);
  watcher.observe(document.documentElement, { attributeFilter: ["class"] });
  repaint();
  return () => watcher.disconnect();
}

export function MapCredit() {
  return (
    <p className="absolute right-0 bottom-0 rounded-tl-lg bg-card px-2 py-1 text-xs text-muted-foreground">
      <a href="https://www.openstreetmap.org/copyright" className="underline-offset-2 hover:underline">
        © OpenStreetMap contributors
      </a>
    </p>
  );
}

export function NoMap() {
  return (
    <p role="alert" className="p-6 text-sm">
      This browser cannot draw the map, because WebGL is turned off or missing. Try another browser.
    </p>
  );
}
