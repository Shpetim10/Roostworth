"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { LocateFixed, Minus, Plus } from "lucide-react";
import { type AddLayerObject, type GeoJSONSource, Map as MapLibre, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { COLOURS, dots, hexagons, type LayerName } from "@/lib/map";
import { BASEMAP_BOUNDS, CELL_OPACITY, HOME_BOUNDS, MAX_ZOOM, minimumMapZoom } from "@/lib/map-view";
import type { Grid } from "@/lib/prediction";
import { cn } from "@/lib/utils";

// The bundler moves MapLibre, so it can no longer find its own worker file.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const MAIN_ROADS = ["trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link"];
const LINES = ["canal", "river", "stream"];

/** MapLibre cannot read CSS variables itself. */
const colour = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

/** Thin diagonal lines that continue from tile to tile. Drawn twice as large, for sharp screens. */
function hatch(lineColour: string) {
  const size = 24;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  context.strokeStyle = lineColour;
  context.lineWidth = 1;
  for (const start of [-size, 0, size]) {
    context.moveTo(start - 2, size + 2);
    context.lineTo(start + size + 2, -2);
  }
  context.stroke();
  return context.getImageData(0, 0, size, size);
}

/** Quiet neutral lines remain visible over the translucent burgundy scale in either theme. */
const hatches = () => ({
  "hatch-low": hatch(colour("foreground")),
  "hatch-high": hatch(colour("foreground")),
});

/** All layers in the colours of the current theme. */
function layers() {
  const cellColours = Array.from({ length: COLOURS }, (_, n) => [n, colour(`map-${n + 1}`)]).flat();

  return [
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
    {
      id: "cells",
      type: "fill",
      source: "cells",
      paint: {
        "fill-color": ["match", ["get", "colour"], ...cellColours, colour("muted")],
        "fill-opacity": CELL_OPACITY,
      },
    },
    {
      id: "hatching",
      type: "fill",
      source: "cells",
      filter: ["get", "hatched"],
      paint: {
        "fill-pattern": ["match", ["get", "colour"], [0, 1], "hatch-low", "hatch-high"],
        "fill-opacity": 0.14,
      },
    },
    {
      id: "cell-borders",
      type: "line",
      source: "cells",
      paint: { "line-color": colour("foreground"), "line-width": 0.5, "line-opacity": 0.22 },
    },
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
    {
      id: "selected-cell",
      type: "line",
      source: "cells",
      filter: ["==", ["get", "cell"], ""],
      paint: { "line-color": colour("foreground"), "line-width": 4 },
    },
    {
      id: "flats",
      type: "circle",
      source: "flats",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 1.1, 16, 2],
        "circle-color": colour("foreground"),
        "circle-stroke-color": colour("background"),
        "circle-stroke-width": 0.5,
        "circle-opacity": 0.7,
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
    bounds: HOME_BOUNDS,
    fitBoundsOptions: { padding: 8 },
    maxBounds: BASEMAP_BOUNDS,
    minZoom: minimumMapZoom(container.clientWidth, container.clientHeight),
    maxZoom: MAX_ZOOM,
    // A page that scrolls keeps scrolling over the map. Zooming takes Ctrl, Cmd or two fingers.
    cooperativeGestures: true,
    dragRotate: false,
    touchPitch: false,
    pitchWithRotate: false,
    // The credit is part of the page below, in the colours of the theme.
    attributionControl: false,
    locale: { "Map.Title": "Map of Tirana" },
  });
}

type HexagonMapProps = {
  grid: Grid | undefined;
  layer: LayerName;
  dimmed: boolean;
  selected: string | null;
  onSelect: (cell: string) => void;
};

/** Draws the background at once, and hexagons and dots as soon as there is an answer. */
export function HexagonMap({ grid, layer, dimmed, selected, onSelect }: HexagonMapProps) {
  const container = useRef<HTMLDivElement>(null);
  /** Null until the map accepts data. */
  const [map, setMap] = useState<MapLibre | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoomLimits, setZoomLimits] = useState({ min: false, max: false });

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
    created.once("style.load", () => {
      for (const [name, image] of Object.entries(hatches())) created.addImage(name, image, { pixelRatio: 2 });
      setMap(created);
    });
    return () => {
      setMap(null);
      created.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    map.setFilter("selected-cell", ["==", ["get", "cell"], selected ?? ""]);
    const click = (event: import("maplibre-gl").MapLayerMouseEvent) => {
      const cell: unknown = event.features?.[0]?.properties.cell;
      if (typeof cell === "string") onSelect(cell);
    };
    const enter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const leave = () => {
      map.getCanvas().style.cursor = "";
    };
    map.on("click", "cells", click);
    map.on("mouseenter", "cells", enter);
    map.on("mouseleave", "cells", leave);
    const limits = () =>
      setZoomLimits({
        min: map.getZoom() <= map.getMinZoom() + 0.01,
        max: map.getZoom() >= map.getMaxZoom() - 0.01,
      });
    map.on("zoomend", limits);
    limits();
    const resize = new ResizeObserver(() => {
      const element = container.current!;
      map.setMinZoom(minimumMapZoom(element.clientWidth, element.clientHeight));
      map.resize();
      limits();
    });
    resize.observe(container.current!);
    return () => {
      map.off("click", "cells", click);
      map.off("mouseenter", "cells", enter);
      map.off("mouseleave", "cells", leave);
      map.off("zoomend", limits);
      resize.disconnect();
    };
  }, [map, selected, onSelect]);

  useEffect(() => {
    if (!map) return;
    map.getSource<GeoJSONSource>("cells")?.setData(hexagons(grid?.cells ?? [], layer));
    map.getSource<GeoJSONSource>("flats")?.setData(dots(grid?.flats ?? []));
  }, [map, grid, layer]);

  useEffect(() => {
    if (!map) return;
    const repaint = () => {
      for (const [name, image] of Object.entries(hatches())) map.updateImage(name, image);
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
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Zoom in"
          disabled={!map || zoomLimits.max}
          onClick={() => map?.zoomIn({ duration: 0 })}
        >
          <Plus aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Zoom out"
          disabled={!map || zoomLimits.min}
          onClick={() => map?.zoomOut({ duration: 0 })}
        >
          <Minus aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Reset view"
          title="Reset view to Tirana"
          disabled={!map}
          onClick={() => map?.fitBounds(HOME_BOUNDS, { padding: 8, duration: 0 })}
        >
          <LocateFixed aria-hidden="true" />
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
