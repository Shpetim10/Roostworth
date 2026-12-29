import { cellToBoundary } from "h3-js";
import { bounds } from "./basemap.json";
import { DRAWN_MAP } from "./map";

/** Display coverage only. Never use this to validate pins or choose prediction cells. */
export const BASEMAP_BOUNDS = bounds as [number, number, number, number];
const [west, south, east, north] = DRAWN_MAP;
export const HOME_BOUNDS: [number, number, number, number] = [
  west - 0.0065,
  south - 0.005,
  east + 0.0065,
  north + 0.005,
];
export const CELL_OPACITY = 0.45;
export const MAX_ZOOM = 19;

/** Balanced display padding; independent of all prediction and pin validation rules. */
export const mapPadding = (width: number, height: number) =>
  Math.min(40, Math.max(18, Math.min(width, height) * 0.055));

const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));

/** Fits every vertex, using the limiting dimension rather than filling/cropping the viewport. */
export function fittedZoom(width: number, height: number, area = HOME_BOUNDS) {
  const [west, south, east, north] = area;
  const padding = mapPadding(width, height);
  return Math.min(
    MAX_ZOOM,
    Math.max(
      0,
      Math.min(
        Math.log2(Math.max(width - 2 * padding, 1) / ((512 * (east - west)) / 360)),
        Math.log2(
          Math.max(height - 2 * padding, 1) / ((512 * (mercatorY(north) - mercatorY(south))) / (2 * Math.PI)),
        ),
      ),
    ),
  );
}

/** A little room to zoom out from home, without turning Tirana into a tiny island. */
export function minimumMapZoom(width: number, height: number, area = HOME_BOUNDS) {
  return Math.max(0, fittedZoom(width, height, area) - 0.2);
}

/** Read API cell boundaries solely to frame them; never creates or changes prediction coverage. */
export function predictionBounds(cells: readonly string[]): [number, number, number, number] {
  if (!cells.length) return [...HOME_BOUNDS];
  const vertices = cells.flatMap((cell) => cellToBoundary(cell, true));
  return [
    Math.min(...vertices.map(([lng]) => lng)),
    Math.min(...vertices.map(([, lat]) => lat)),
    Math.max(...vertices.map(([lng]) => lng)),
    Math.max(...vertices.map(([, lat]) => lat)),
  ];
}
