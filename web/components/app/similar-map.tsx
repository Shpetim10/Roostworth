"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { Minus, Plus } from "lucide-react";
import { Map as MapLibre, Marker, type PositionAnchor, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { Pin } from "@/lib/flat";
import { around, numberedPlaces } from "@/lib/map";
import { mapLayers } from "@/lib/map-style";
import { BASEMAP_BOUNDS, minimumMapZoom } from "@/lib/map-view";

// The bundler moves MapLibre, so it can no longer find its own worker file.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const PADDING = 32;
/** Without the street detail of the large map, there is nothing more to see closer up. */
const MAX_ZOOM = 16;
const BACKGROUND = ["background", "parks", "water", "rivers", "small-roads", "road-casing", "main-roads"];

/** The background of the large map, in the colours of the current theme. */
const layers = () =>
  mapLayers((name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()).filter(
    ({ id }) => BACKGROUND.includes(id),
  );

type Landmark = Pin & { name: string };
type Places = { pin: Pin; positions: Pin[]; landmark?: Landmark };

/** What the map shows at first. With a landmark that is also the area of the pin, about 800 m on each side. */
const view = ({ pin: { lat, lng }, positions, landmark }: Places) =>
  around(
    landmark
      ? [landmark, { lat: lat - 0.007, lng: lng - 0.01 }, { lat: lat + 0.007, lng: lng + 0.01 }]
      : [{ lat, lng }, ...positions],
  );

/** Moves the map so that it shows every place. */
function frame(map: MapLibre, places: Places) {
  const { clientWidth: width } = map.getContainer();
  // The name of the landmark needs room, and on the right the zoom buttons as well.
  const padding = places.landmark
    ? { top: 48, bottom: PADDING, left: width * 0.2, right: width * 0.33 }
    : PADDING;
  map.fitBounds(view(places), { padding, duration: 0 });
  // A wide, low map may not zoom out far enough for both. Then the pin comes first.
  const { lat, lng } = places.pin;
  if (places.landmark && !map.getBounds().contains([lng, lat])) map.setCenter([lng, lat]);
}

/** Throws if the browser has no WebGL. */
function createMap(container: HTMLElement, places: Places) {
  const file = (name: string) => ({
    type: "geojson" as const,
    data: new URL(`/map/${name}.geojson`, window.location.origin).href,
  });

  const map = new MapLibre({
    container,
    style: {
      version: 8,
      sources: { roads: file("roads"), water: file("water"), parks: file("parks") },
      layers: layers(),
    },
    bounds: view(places),
    fitBoundsOptions: { padding: PADDING },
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

/** Text on the map is HTML, because MapLibre would need a font file for it. The table says the same. */
function marker(text: string, className: string, { lat, lng }: Pin, anchor: PositionAnchor = "center") {
  const element = document.createElement("div");
  element.ariaHidden = "true";
  element.className = `rounded-full border px-1.5 text-xs font-semibold tabular-nums ${className}`;
  element.textContent = text;
  return new Marker({ element, anchor }).setLngLat([lng, lat]);
}

const NONE: Pin[] = [];

/** The pin, and each flat with its number in the table. Or the pin and a landmark that everyone knows. */
export function SimilarMap({
  pin,
  positions = NONE,
  landmark,
  label = "Your flat",
  zoomLabels = ["Zoom in on similar flats", "Zoom out from similar flats"],
}: Partial<Places> & { pin: Pin; label?: string; zoomLabels?: [string, string] }) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let created: MapLibre;
    try {
      created = createMap(container.current!, { pin, positions, landmark });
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
    const element = container.current!;
    const resize = new ResizeObserver(() => {
      map.setMinZoom(minimumMapZoom(element.clientWidth, element.clientHeight));
      map.resize();
    });
    resize.observe(element);
    const repaint = () => {
      for (const layer of layers())
        for (const [name, value] of Object.entries(layer.paint ?? {}))
          map.setPaintProperty(layer.id, name as "fill-color", value);
    };
    // The theme is a class on <html>. Watching it is safer than useTheme, which changes before the class.
    const watcher = new MutationObserver(repaint);
    watcher.observe(document.documentElement, { attributeFilter: ["class"] });
    repaint();
    return () => {
      resize.disconnect();
      watcher.disconnect();
    };
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const markers = numberedPlaces(positions)
      // The most similar flats lie on top.
      .reverse()
      .map((place) => marker(place.numbers.join(", "), "bg-card text-card-foreground", place));
    // Above its place if it lies north of the pin, below it otherwise, so that it never covers the pin.
    if (landmark)
      markers.push(
        marker(
          landmark.name,
          "bg-card text-card-foreground",
          landmark,
          landmark.lat > pin.lat ? "bottom" : "top",
        ),
      );
    markers.push(marker(label, "border-primary bg-primary text-primary-foreground", pin));
    for (const each of markers) each.addTo(map);
    const reframe = () => frame(map, { pin, positions, landmark });
    reframe();
    // In another size, such as full screen, the landmark could be outside.
    if (landmark) map.on("resize", reframe);
    return () => {
      map.off("resize", reframe);
      for (const each of markers) each.remove();
    };
  }, [map, pin, positions, landmark, label]);

  if (failed)
    return (
      <p role="alert" className="p-6 text-sm">
        This browser cannot draw the map, because WebGL is turned off or missing. Try another browser.
      </p>
    );

  return (
    <>
      {/* MapLibre sets position: relative on its container, so the size comes from the parent. */}
      <div ref={container} className="size-full" />
      <div className="absolute top-3 right-3 flex flex-col gap-2">
        <Button
          variant="outline"
          size="icon-lg"
          aria-label={zoomLabels[0]}
          disabled={!map}
          onClick={() => map?.zoomIn({ duration: 0 })}
        >
          <Plus aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label={zoomLabels[1]}
          disabled={!map}
          onClick={() => map?.zoomOut({ duration: 0 })}
        >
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
