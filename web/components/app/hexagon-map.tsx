"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { LocateFixed, Minus, Plus } from "lucide-react";
import type { FeatureCollection } from "geojson";
import { type GeoJSONSource, Map as MapLibre, setWorkerUrl } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { dots, hexagons, type LayerName } from "@/lib/map";
import {
  BASEMAP_BOUNDS,
  HOME_BOUNDS,
  MAX_ZOOM,
  minimumMapZoom,
  mapPadding,
  predictionBounds,
} from "@/lib/map-view";
import { bindMapWheel } from "@/lib/map-wheel";
import type { MapMoney } from "@/lib/map-rental";
import { mapLayers } from "@/lib/map-style";
import { detailLoader } from "@/lib/map-detail";
import type { Grid } from "@/lib/prediction";
import { cn } from "@/lib/utils";

// The bundler moves MapLibre, so it can no longer find its own worker file.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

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
        labels: file("detail/labels"),
        "road-labels": file("detail/road-labels"),
        detail: { ...empty, tolerance: 0, maxzoom: 19 },
        cells: empty,
        flats: empty,
      },
      "font-faces": { Geist: new URL("/map/Geist-Regular.woff2", window.location.origin).href },
      layers: mapLayers(colour),
    },
    // Hexagons have their centre on the drawn map and reach about 500 m beyond it.
    bounds: HOME_BOUNDS,
    fitBoundsOptions: { padding: mapPadding(container.clientWidth, container.clientHeight) },
    maxBounds: BASEMAP_BOUNDS,
    minZoom: minimumMapZoom(container.clientWidth, container.clientHeight),
    maxZoom: MAX_ZOOM,
    // One ResizeObserver below owns framing, including parent layout changes.
    trackResize: false,
    // Native wheel/trackpad and touch gestures, constrained to local coverage.
    cooperativeGestures: false,
    scrollZoom: false,
    // The built-in two-finger tap shortcut also fires after short two-finger pans.
    doubleClickZoom: false,
    clickTolerance: 3,
    renderWorldCopies: false,
    dragRotate: false,
    touchPitch: false,
    pitchWithRotate: false,
    // The credit is part of the page below, in the colours of the theme.
    attributionControl: false,
    locale: { "Map.Title": "Map of Tirana" },
  });
}

/** The lowest full-coverage scale; the frame has already made room for all H3 vertices. */
function restoreMapView(map: MapLibre, area: [number, number, number, number]) {
  const element = map.getContainer();
  const width = element.clientWidth,
    height = element.clientHeight;
  const camera = map.cameraForBounds(area, { padding: mapPadding(width, height) });
  if (camera) map.jumpTo({ ...camera, zoom: minimumMapZoom(width, height, area) });
}

type HexagonMapProps = {
  grid: Grid | undefined;
  layer: LayerName;
  dimmed: boolean;
  selected: string | null;
  onSelect: (cell: string) => void;
  money?: MapMoney;
};

/** Draws the background at once, and hexagons and dots as soon as there is an answer. */
export function HexagonMap({ grid, layer, dimmed, selected, onSelect, money }: HexagonMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const cellKey =
    grid?.cells
      .map(({ cell }) => cell)
      .sort()
      .join(",") ?? "";
  const area = useMemo(() => predictionBounds(cellKey ? cellKey.split(",") : []), [cellKey]);
  /** Null until the map accepts data. */
  const [map, setMap] = useState<MapLibre | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoomLimits, setZoomLimits] = useState({ min: false, max: false });
  const [zoom, setZoom] = useState<number | null>(null);
  const [detailStatus, setDetailStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [detailRetry, setDetailRetry] = useState(0);
  const loadDetail = useRef<ReturnType<typeof detailLoader> | null>(null);
  const navigated = useRef(false);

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
    map.setFilter("selected-halo", ["==", ["get", "cell"], selected ?? ""]);
    let dragged = false;
    const drag = () => {
      dragged = true;
      navigated.current = true;
      map.getCanvas().style.cursor = "grabbing";
    };
    const end = () => {
      map.getCanvas().style.cursor = "grab";
    };
    const gesture = (event: { originalEvent?: Event }) => {
      dragged = true;
      if (event.originalEvent) navigated.current = true;
    };
    const start = (event: { originalEvent: MouseEvent | TouchEvent }) => {
      dragged = "touches" in event.originalEvent && event.originalEvent.touches.length > 1;
    };
    const click = (event: import("maplibre-gl").MapLayerMouseEvent) => {
      if (dragged || map.isMoving()) return;
      const cell: unknown = event.features?.[0]?.properties.cell;
      if (typeof cell === "string") onSelect(cell);
    };
    const enter = () => {
      map.getCanvas().style.cursor = "grab";
    };
    const leave = () => {
      map.getCanvas().style.cursor = "grab";
      map.setFilter("hover-cell", ["==", ["get", "cell"], ""]);
    };
    const hover = (event: import("maplibre-gl").MapLayerMouseEvent) => {
      if (map.isMoving()) return;
      const cell: unknown = event.features?.[0]?.properties.cell;
      map.setFilter("hover-cell", ["==", ["get", "cell"], typeof cell === "string" ? cell : ""]);
    };
    map.getCanvas().style.cursor = "grab";
    map.on("zoomstart", gesture);
    map.on("dragend", end);
    map.on("mousedown", start);
    map.on("touchstart", start);
    map.on("dragstart", drag);
    map.on("click", "cells", click);
    map.on("mouseenter", "cells", enter);
    map.on("mousemove", "cells", hover);
    map.on("mouseleave", "cells", leave);
    const limits = () => {
      setZoom(map.getZoom());
      setZoomLimits({
        min: map.getZoom() <= map.getMinZoom() + 0.01,
        max: map.getZoom() >= map.getMaxZoom() - 0.01,
      });
    };
    map.on("zoomend", limits);
    limits();
    return () => {
      map.off("click", "cells", click);
      map.off("zoomstart", gesture);
      map.off("dragend", end);
      map.off("mousedown", start);
      map.off("touchstart", start);
      map.off("dragstart", drag);
      map.off("mouseenter", "cells", enter);
      map.off("mousemove", "cells", hover);
      map.off("mouseleave", "cells", leave);
      map.off("zoomend", limits);
    };
  }, [map, selected, onSelect]);

  useEffect(() => {
    if (!map) return;
    const element = map.getContainer().parentElement!;
    const navigating = () => {
      navigated.current = true;
    };
    element.addEventListener("wheel", navigating, { capture: true, passive: true });
    const unbind = bindMapWheel(map);
    return () => {
      unbind();
      element.removeEventListener("wheel", navigating, { capture: true });
    };
  }, [map]);

  useEffect(() => {
    if (!map) return;
    let previousSize = "";
    const configure = (force = false) => {
      const element = map.getContainer();
      const width = element.clientWidth,
        height = element.clientHeight;
      const size = `${width}:${height}`;
      if (!force && size === previousSize) return;
      if (force) navigated.current = false;
      const atHome = !navigated.current;
      previousSize = size;
      map.setMinZoom(0);
      map.resize(undefined, false);
      map.setMinZoom(minimumMapZoom(width, height, area));
      if (atHome) restoreMapView(map, area);
    };
    configure(true);
    const resize = new ResizeObserver(() => configure());
    resize.observe(map.getContainer());
    return () => resize.disconnect();
  }, [map, area]);

  useEffect(() => {
    if (!map) return;
    loadDetail.current ??= detailLoader();
    let controller: AbortController | undefined;
    let detailTimer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;
    let painted: FeatureCollection | undefined;
    const coarse = (visible: boolean) => {
      for (const id of ["parks", "water", "rivers", "small-roads", "road-casing", "main-roads"])
        map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    };
    const preview = () => {
      // Newly exposed geography stays readable before its local detail chunk is ready.
      if (map.getZoom() >= 14) coarse(true);
    };
    const update = async () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const bounds = map.getBounds();
      const currentZoom = map.getZoom();
      if (currentZoom < 14) {
        coarse(true);
        setDetailStatus("idle");
        return;
      }
      setDetailStatus("loading");
      try {
        const data = await loadDetail.current!(
          [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
          currentZoom,
          signal,
        );
        if (disposed || signal.aborted) return;
        const source = map.getSource<GeoJSONSource>("detail");
        if (!source) return;
        if (painted !== data) await source.setData(data);
        if (!map.loaded()) await map.once("idle");
        if (disposed || signal.aborted) return;
        painted = data;
        coarse(false);
        setDetailStatus("ready");
      } catch {
        if (disposed || signal.aborted) return;
        coarse(true);
        setDetailStatus("error");
      }
    };
    const schedule = () => {
      clearTimeout(detailTimer);
      detailTimer = setTimeout(() => void update(), 100);
    };
    map.on("movestart", preview);
    map.on("moveend", schedule);
    void update();
    return () => {
      disposed = true;
      controller?.abort();
      clearTimeout(detailTimer);
      map.off("movestart", preview);
      map.off("moveend", schedule);
    };
  }, [map, detailRetry]);

  useEffect(() => {
    if (!map) return;
    map.getSource<GeoJSONSource>("cells")?.setData(hexagons(grid?.cells ?? [], layer, money));
  }, [map, grid, layer, money]);

  useEffect(() => {
    if (!map) return;
    map.getSource<GeoJSONSource>("flats")?.setData(dots(grid?.flats ?? []));
  }, [map, grid]);

  useEffect(() => {
    if (!map) return;
    const repaint = () => {
      for (const [name, image] of Object.entries(hatches())) map.updateImage(name, image);
      for (const layer of mapLayers(colour)) {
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
      <div
        ref={container}
        data-geographic-detail={detailStatus}
        className={cn("size-full transition-opacity", dimmed && "opacity-50")}
      />
      <div className="absolute top-3 right-3 flex flex-col gap-2">
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Zoom in"
          disabled={!map || zoomLimits.max}
          onClick={() => {
            navigated.current = true;
            map?.zoomIn({ duration: 0 });
          }}
        >
          <Plus aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Zoom out"
          disabled={!map || zoomLimits.min}
          onClick={() => {
            navigated.current = true;
            map?.zoomOut({ duration: 0 });
          }}
        >
          <Minus aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Reset view"
          title="Reset view to Tirana"
          disabled={!map}
          onClick={() => {
            navigated.current = false;
            if (map) restoreMapView(map, area);
          }}
        >
          <LocateFixed aria-hidden="true" />
        </Button>
        <span
          role="meter"
          aria-label="Map zoom"
          aria-valuenow={zoom ?? map?.getZoom() ?? 0}
          aria-valuemin={map?.getMinZoom() ?? 0}
          aria-valuemax={MAX_ZOOM}
          className="rounded-md border bg-card px-1 py-1 text-center text-xs tabular-nums"
        >
          {zoom === null ? "—" : zoom.toFixed(1)}
        </span>
      </div>
      {detailStatus === "loading" && (
        <p role="status" className="absolute bottom-9 left-3 rounded-md border bg-card px-3 py-2 text-xs">
          Loading street detail…
        </p>
      )}
      {detailStatus === "error" && (
        <div
          role="status"
          className="absolute bottom-9 left-3 max-w-[calc(100%-6rem)] rounded-md border bg-card p-3 text-xs"
        >
          <p>Street detail unavailable. The overview map is still available.</p>
          <Button variant="outline" className="mt-2 min-h-11" onClick={() => setDetailRetry((n) => n + 1)}>
            Retry street detail
          </Button>
        </div>
      )}
      <p className="absolute right-0 bottom-0 rounded-tl-lg bg-card px-2 py-1 text-xs text-muted-foreground">
        <a href="https://www.openstreetmap.org/copyright" className="underline-offset-2 hover:underline">
          © OpenStreetMap contributors
        </a>
      </p>
    </>
  );
}
