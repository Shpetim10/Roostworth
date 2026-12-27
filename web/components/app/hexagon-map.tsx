"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { Minus, Plus } from "lucide-react";
import { type AddLayerObject, type GeoJSONSource, Map as MapLibre, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { BANDS, dots, DRAWN_MAP, hexagons } from "@/lib/map";
import type { Grid } from "@/lib/prediction";
import { cn } from "@/lib/utils";

// The bundler moves MapLibre, so it can no longer find its own worker file.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const MAIN_ROADS = ["trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link"];
const LINES = ["canal", "river", "stream"];

/** All layers in the colours of the current theme. MapLibre cannot read CSS variables itself. */
function layers() {
  const style = getComputedStyle(document.documentElement);
  const colour = (name: string) => style.getPropertyValue(`--${name}`).trim();
  const bandColours = Array.from({ length: BANDS }, (_, band) => [band, colour(`map-${band + 1}`)]).flat();

  return [
    { id: "background", type: "background", paint: { "background-color": colour("muted") } },
    {
      id: "parks",
      type: "fill",
      source: "parks",
      paint: { "fill-color": colour("chart-4"), "fill-opacity": 0.35 },
    },
    {
      id: "water",
      type: "fill",
      source: "water",
      filter: ["!", ["in", ["get", "type"], ["literal", LINES]]],
      paint: { "fill-color": colour("chart-3"), "fill-opacity": 0.5 },
    },
    {
      id: "rivers",
      type: "line",
      source: "water",
      filter: ["in", ["get", "type"], ["literal", LINES]],
      paint: { "line-color": colour("chart-3"), "line-opacity": 0.5, "line-width": 1.5 },
    },
    {
      id: "small-roads",
      type: "line",
      source: "roads",
      minzoom: 13,
      filter: ["!", ["in", ["get", "type"], ["literal", MAIN_ROADS]]],
      paint: { "line-color": colour("input"), "line-width": 0.75 },
    },
    {
      id: "main-roads",
      type: "line",
      source: "roads",
      filter: ["in", ["get", "type"], ["literal", MAIN_ROADS]],
      paint: { "line-color": colour("chart-3"), "line-width": 1.5 },
    },
    {
      id: "cells",
      type: "fill",
      source: "cells",
      paint: {
        "fill-color": ["match", ["get", "band"], ...bandColours, colour("muted")],
        "fill-opacity": 0.85,
      },
    },
    {
      id: "cell-borders",
      type: "line",
      source: "cells",
      paint: { "line-color": colour("background"), "line-width": 1 },
    },
    {
      id: "flats",
      type: "circle",
      source: "flats",
      paint: {
        "circle-radius": 2.5,
        "circle-color": colour("foreground"),
        "circle-stroke-color": colour("background"),
        "circle-stroke-width": 1,
      },
    },
  ] as AddLayerObject[];
}

function createMap(container: HTMLElement) {
  const file = (name: string) => ({
    type: "geojson" as const,
    data: new URL(`/map/${name}.geojson`, window.location.origin).href,
  });
  const empty = { type: "geojson" as const, data: { type: "FeatureCollection" as const, features: [] } };
  const [west, south, east, north] = DRAWN_MAP;

  return new MapLibre({
    container,
    style: {
      version: 8,
      sources: {
        roads: file("roads"),
        water: file("water"),
        parks: file("parks"),
        cells: empty,
        flats: empty,
      },
      layers: layers() as never,
    },
    // Hexagons have their centre on the drawn map and reach about 500 m beyond it.
    bounds: [west - 0.0065, south - 0.005, east + 0.0065, north + 0.005],
    fitBoundsOptions: { padding: 8 },
    maxBounds: [west - 0.1, south - 0.1, east + 0.1, north + 0.1],
    maxZoom: 16,
    // A page that scrolls keeps scrolling over the map. Zooming takes Ctrl, Cmd or two fingers.
    cooperativeGestures: true,
    dragRotate: false,
    touchPitch: false,
    pitchWithRotate: false,
    // The credit is part of the page below, in the colours of the theme.
    attributionControl: false,
    locale: { "Map.Title": "Map of Tirana with predicted yearly income" },
  });
}

/** Draws the background at once, and hexagons and dots as soon as there is an answer. */
export function HexagonMap({ grid, dimmed }: { grid: Grid | undefined; dimmed: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  /** Null until the map accepts data. */
  const [map, setMap] = useState<MapLibre | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let created: MapLibre;
    try {
      created = createMap(container.current!);
    } catch {
      // No WebGL in this browser.
      queueMicrotask(() => setFailed(true));
      return;
    }
    created.touchZoomRotate.disableRotation();
    created.once("style.load", () => setMap(created));
    return () => {
      setMap(null);
      created.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    map.getSource<GeoJSONSource>("cells")?.setData(hexagons(grid?.cells ?? []));
    map.getSource<GeoJSONSource>("flats")?.setData(dots(grid?.flats ?? []));
  }, [map, grid]);

  useEffect(() => {
    if (!map) return;
    const repaint = () => {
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
  }, [map]);

  if (failed)
    return (
      <p role="alert" className="p-6 text-sm">
        This browser cannot draw the map, because WebGL is turned off or missing. Try another browser.
      </p>
    );

  return (
    <>
      {/* MapLibre sets position: relative on its container, so the size comes from the parent. */}
      <div ref={container} className={cn("size-full transition-opacity", dimmed && "opacity-50")} />
      <div className="absolute top-3 right-3 flex flex-col gap-2">
        <Button variant="outline" size="icon-lg" aria-label="Zoom in" onClick={() => map?.zoomIn()}>
          <Plus aria-hidden="true" />
        </Button>
        <Button variant="outline" size="icon-lg" aria-label="Zoom out" onClick={() => map?.zoomOut()}>
          <Minus aria-hidden="true" />
        </Button>
      </div>
      <p className="absolute right-0 bottom-0 rounded-tl-lg bg-card px-2 py-1 text-xs text-muted-foreground">
        <a href="https://www.openstreetmap.org/copyright" className="underline-offset-2 hover:underline">
          © OpenStreetMap contributors
        </a>
      </p>
    </>
  );
}
