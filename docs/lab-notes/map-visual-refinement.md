# Map visual refinement

28 December 2026. Branch: `feature/map-visual-refinement`, from latest `main`
at `3070ba2`. Existing work and stashes were preserved.

## Presentation

- Hexagon fills use 45% opacity, shared with the legend. Borders are 0.5px at
  22% opacity. Hatching uses thinner, more widely spaced lines at 14% opacity.
  The selected-cell highlight stays prominent and unchanged.
- Roads have zoom-dependent widths and a subtle casing on major routes. Road
  details remain visible above the translucent analytical fills. Parks and water
  have stronger sage/taupe contrast beneath them. Listing markers are smaller
  (1.1–2px depending on zoom), with a lighter stroke and lower opacity.
- Map-only semantic CSS variables preserve the burgundy/sage/ivory palette in
  both themes. General page colours, fonts and other pages were not redesigned.
- The legend is a compact horizontal scale with separate categories, lower/higher
  labels, numerical thresholds and units. It uses the exact existing `legend()`
  output and the same map colour tokens and opacity. If the existing classifier
  collapses groups because values coincide, the legend continues to show only
  those actual groups rather than inventing thresholds. The hatching indicator is
  separate. Existing sources, example notices, explanations and warnings remain.
- Reviewed the user's [Tirana-41 map presentation](https://github.com/sarapetro/tirana-41/blob/main/app/static/js/map.js)
  for its quiet geographic background, burgundy categories and restrained markers.
  Roostworth retains MapLibre, its local GeoJSON sources and offline worker; none
  of that reference's external tiles or Leaflet architecture was introduced.

## Geographic context, not prediction coverage

The existing local Geofabrik/OpenStreetMap GeoPackage was available as
`albania.gpkg`. Its original roads, waterways, water areas and park classes were
used for the three display exports. No new source, layer of model inputs or
internet map service was added.

Display bounds are **19.742–19.892 longitude, 41.2665–41.3775 latitude**. This
adds approximately 2.5km in each direction around the previous export. The
display bounds live separately in `web/lib/basemap.json`; `DRAWN_MAP` remains
`[19.773, 41.29, 19.861, 41.354]`.

| Display file | Bytes | Simplification |
| --- | ---: | ---: |
| roads.geojson | 1,947,135 | 3m |
| water.geojson | 132,580 | 3m |
| parks.geojson | 78,546 | 3m |

Every file remains below the existing 3,000,000-byte limit. All original source
classes were retained. Their properties remain `type` only. The small frontend
export utility can reproduce the display files without running the ML loader:

```powershell
.\.venv\Scripts\python.exe web/scripts/export-basemap.py path/to/albania.gpkg
```

It reads the supplied GeoPackage and writes only the three files in
`web/public/map/`. It never loads or writes listings, places, training/test data,
ML features, models or prediction grids. It requires the project's existing Python
geospatial packages and introduces no dependencies.

The existing ML loader is deliberately unchanged. If it is run again and rewrites
the original smaller display exports, rerun this frontend utility afterwards to
restore the extended visual context. The committed map files need no GeoPackage
or network connection at runtime.

The responsive minimum zoom covers the actual viewport with the available
geography. Panning is restricted to those display bounds; maximum zoom remains
16. **Reset view** returns to the existing Tirana home bounds. On a wide viewport,
the fitted home view can already be at minimum zoom, in which case Zoom out is
correctly disabled. Existing zoom buttons, cooperative gestures, selection,
Show as list and Test my flat here remain available.

## Scope verification

No backend implementation, ML model, dataset used by the models, `places.parquet`,
geographic feature input, training/test data, API contract/endpoint, financial
calculation, classification threshold, H3 geometry, `DRAWN_MAP`, pin validation or
prediction coverage was modified. Only the three frontend geographic display
exports were extended. The original local GeoPackage itself was read only.

## Checks

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm test`: 162/162 tests passed across seven files. These include the existing
  classification/pin tests and new display-coverage, responsive minimum-zoom and
  GeoJSON size/schema checks.
- `npm run build`: passed. The existing warning about an external
  `C:\Users\sara\package-lock.json` did not affect the build.
- Playwright: **78/78 map checks passed**, in two sequential runs (26 for desktop
  light/mobile dark, then 52 for desktop dark/mobile light/tablet light/tablet dark)
  with one worker. Files: `map-visual.spec.ts`, `map.spec.ts` and
  `hexagon-details.spec.ts`. These cover minimum/maximum zoom, panning/reset,
  legend thresholds and horizontal layout, all four layers, selection, accessible
  list sorting, Test my flat here, privacy, theme switching, no WebGL and blocked
  external requests. Existing pixel smoke tests now detect the quieter 45% tint
  while excluding dark UI cards; the required painted-area share is unchanged.
- Home, minimum and maximum zoom screenshots were captured in all six viewport/
  theme combinations. Desktop light, mobile dark, the legend and maximum-zoom
  road details were inspected visually.
- `ruff format` / `ruff check web/scripts/export-basemap.py`: passed.
- `git diff --check`: passed. `git diff --quiet` confirmed that `api/`, `ml/`,
  `data/`, training entry points, `map.ts`, `flat.ts` and `finance.ts` were unchanged.

Historical Task 29/35 screenshots regenerated by regression tests were restored.
Only the new map refinement screenshots are included.

## Manual check

Run `.\.venv\Scripts\python.exe start.py --demo` from the repository root, then
open `http://127.0.0.1:3000/map`.

1. Compare all four layers and the lower-to-higher scale in light and dark themes.
   Roads, parks and water should remain readable through the coloured cells.
2. Zoom out to the disabled limit, pan towards the edges, zoom in to the maximum
   and use Reset view. Repeat at desktop and phone widths.
3. Click a cell, close/reopen the details and select another. Check the prominent
   selection outline and use Test my flat here to open the Simulator.
4. Use Show as list, sort using the keyboard and select an area. Confirm the same
   values, warnings and navigation are retained.
5. Block external internet requests and reload. Map files, worker, styling and
   fonts should still load locally. Predictions still require the local API.

Screenshots are in `docs/screenshots/map-refinement/`.
