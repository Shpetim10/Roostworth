"use client";

import { Minus, Plus } from "lucide-react";
import { type Map as MapLibre, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import {
  createBaseMap,
  followSize,
  followTheme,
  groundLayers,
  MapCredit,
  NoMap,
  roadLayers,
} from "@/components/app/base-map";
import { Button } from "@/components/ui/button";
import type { Pin } from "@/lib/flat";
import { around, numberedPlaces } from "@/lib/map";

const layers = () => [...groundLayers(), ...roadLayers()];
const PADDING = 32;

/** Text on the map is HTML, because MapLibre would need a font file for it. The table says the same. */
function marker(text: string, className: string, { lat, lng }: Pin) {
  const element = document.createElement("div");
  element.ariaHidden = "true";
  element.className = `rounded-full border px-1.5 text-xs font-semibold tabular-nums ${className}`;
  element.textContent = text;
  return new Marker({ element }).setLngLat([lng, lat]);
}

/** The pin, and each flat with its number in the table. */
export function SimilarMap({ pin, positions }: { pin: Pin; positions: Pin[] }) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let created: MapLibre;
    try {
      created = createBaseMap(container.current!, {
        bounds: around([pin, ...positions]),
        padding: PADDING,
        layers: layers(),
      });
    } catch {
      // No WebGL in this browser.
      queueMicrotask(() => setFailed(true));
      return;
    }
    created.once("style.load", () => setMap(created));
    return () => {
      setMap(null);
      created.remove();
    };
    // Later flats move the map in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!map) return;
    const stopSize = followSize(map, container.current!);
    const stopTheme = followTheme(map, layers);
    return () => {
      stopSize();
      stopTheme();
    };
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const markers = numberedPlaces(positions)
      // The most similar flats lie on top.
      .reverse()
      .map((place) => marker(place.numbers.join(", "), "bg-card text-card-foreground", place));
    markers.push(marker("Your flat", "border-primary bg-primary text-primary-foreground", pin));
    for (const each of markers) each.addTo(map);
    map.fitBounds(around([pin, ...positions]), { padding: PADDING, duration: 0 });
    return () => {
      for (const each of markers) each.remove();
    };
  }, [map, pin, positions]);

  if (failed) return <NoMap />;

  return (
    <>
      {/* MapLibre sets position: relative on its container, so the size comes from the parent. */}
      <div ref={container} className="size-full" />
      <div className="absolute top-3 right-3 flex flex-col gap-2">
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Zoom in on similar flats"
          disabled={!map}
          onClick={() => map?.zoomIn({ duration: 0 })}
        >
          <Plus aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Zoom out from similar flats"
          disabled={!map}
          onClick={() => map?.zoomOut({ duration: 0 })}
        >
          <Minus aria-hidden="true" />
        </Button>
      </div>
      <MapCredit />
    </>
  );
}
