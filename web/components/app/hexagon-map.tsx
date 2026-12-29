"use client";

import { LocateFixed, Minus, Plus } from "lucide-react";
import type { AddLayerObject, GeoJSONSource, Map as MapLibre } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import {
  colour,
  createBaseMap,
  followSize,
  followTheme,
  groundLayers,
  MapCredit,
  NoMap,
  roadLayers,
} from "@/components/app/base-map";
import { Button } from "@/components/ui/button";
import { COLOURS, dots, hexagons, type LayerName } from "@/lib/map";
import { CELL_OPACITY, HOME_BOUNDS } from "@/lib/map-view";
import type { Grid } from "@/lib/prediction";
import { cn } from "@/lib/utils";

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
    ...groundLayers(),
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
    ...roadLayers(),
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

const empty = { type: "geojson" as const, data: { type: "FeatureCollection" as const, features: [] } };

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
      created = createBaseMap(container.current!, {
        // Hexagons have their centre on the drawn map and reach about 500 m beyond it.
        bounds: HOME_BOUNDS,
        padding: 8,
        layers: layers(),
        sources: { cells: empty, flats: empty },
      });
    } catch {
      // No WebGL in this browser.
      queueMicrotask(() => setFailed(true));
      return;
    }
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
    const stopFollowing = followSize(map, container.current!, limits);
    return () => {
      map.off("click", "cells", click);
      map.off("mouseenter", "cells", enter);
      map.off("mouseleave", "cells", leave);
      map.off("zoomend", limits);
      stopFollowing();
    };
  }, [map, selected, onSelect]);

  useEffect(() => {
    if (!map) return;
    map.getSource<GeoJSONSource>("cells")?.setData(hexagons(grid?.cells ?? [], layer));
    map.getSource<GeoJSONSource>("flats")?.setData(dots(grid?.flats ?? []));
  }, [map, grid, layer]);

  useEffect(() => {
    if (!map) return;
    return followTheme(map, layers, () => {
      for (const [name, image] of Object.entries(hatches())) map.updateImage(name, image);
    });
  }, [map]);

  if (failed) return <NoMap />;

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
      <MapCredit />
    </>
  );
}
