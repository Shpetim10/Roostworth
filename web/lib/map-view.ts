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

/** Lowest scale that covers the frame with existing geography, centred on the prediction bounds. */
export function coverageZoom(width: number, height: number, area = HOME_BOUNDS) {
  const [west, south, east, north] = BASEMAP_BOUNDS;
  const centreX = (area[0] + area[2]) / 2;
  const centreY = (mercatorY(area[1]) + mercatorY(area[3])) / 2;
  const spanX = (2 * Math.min(centreX - west, east - centreX)) / 360;
  const spanY = (2 * Math.min(centreY - mercatorY(south), mercatorY(north) - centreY)) / (2 * Math.PI);
  return Math.max(
    0,
    Math.log2(Math.max(width, 1) / (512 * spanX)),
    Math.log2(Math.max(height, 1) / (512 * spanY)),
  );
}

/** Expand the height, never shrink the width or crop H3 vertices to fit a short screen.
 * The document can scroll normally when the complete map is taller than the screen.
 */
export function mapFrameHeight(width: number, area = HOME_BOUNDS) {
  const scale = 512 * 2 ** coverageZoom(width, 1, area);
  const predictionHeight = (scale * (mercatorY(area[3]) - mercatorY(area[1]))) / (2 * Math.PI);
  // Using the width also bounds the padding when the height is the shorter side.
  return Math.ceil(predictionHeight + 2 * mapPadding(width, width) + 2);
}

/** Complete predictions at minimum zoom, without showing beyond the offline coverage.
 * The responsive frame supplies enough height for these two constraints to agree.
 */
export function minimumMapZoom(width: number, height: number, area = HOME_BOUNDS) {
  return Math.min(fittedZoom(width, height, area), coverageZoom(width, height, area));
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
