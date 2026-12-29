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

/** Cover the viewport with available geography, including on tall phones or wide desktops. */
export function minimumMapZoom(width: number, height: number) {
  const [west, south, east, north] = BASEMAP_BOUNDS;
  const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const spanX = (east - west) / 360;
  const spanY = (mercatorY(north) - mercatorY(south)) / (2 * Math.PI);
  return Math.min(
    MAX_ZOOM,
    Math.max(
      0,
      Math.log2(Math.max(width, 1) / (512 * spanX)),
      Math.log2(Math.max(height, 1) / (512 * spanY)),
    ),
  );
}
