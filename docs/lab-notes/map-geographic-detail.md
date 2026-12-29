# Offline map geography and navigation

29 December 2026. Branch: `feature/map-geographic-detail`, based on main
`ff840dd`. Following visual review, the user approved committing, pushing the
feature branch and merging it into the latest main on 29 December 2026.

## Display changes

- Selection uses the semantic `map-selection` token: Royal Burgundy in light
  mode and a contrasting burgundy in dark mode, at 2px with a quiet 3.5px halo.
  Hover has a separate, lighter outline. Selection and hover do not change H3
  geometry or the existing details panel.
- Dark map tokens distinguish neutral burgundy land, sage parks, blue-green water,
  cream main roads and quieter secondary streets. Water and parks retain their
  geographic colours over analytical fills. All colours are semantic CSS variables;
  the classifier, five colour categories and legend thresholds are unchanged.
- Fills fade progressively from 45% at overview zoom to 12% at zoom 19. Hatching
  fades from 9% to 2.5%; cell boundaries stay thin. Listing markers remain small.
- Native wheel and trackpad zoom no longer require Ctrl. MapLibre's cursor-centred
  zoom, drag and touch gestures remain constrained to the existing display bounds.
  A drag cannot select a hexagon. Minimum zoom stays responsive; maximum zoom is 19.
  Zoom buttons and Reset view are retained, with an accessible zoom-level meter.

## Original source, separate display export

Inspected the existing `C:\Users\sara\Downloads\albania.gpkg`, the same Geofabrik
Albania/OpenStreetMap source used by the earlier visual basemap export. No source
was downloaded or substituted. Reviewed the
[Tirana-41 map](https://github.com/sarapetro/tirana-41/blob/main/app/static/js/map.js)
for geographic readability and navigation only. Its Leaflet/CARTO implementation
and external tiles were not copied.

`web/scripts/export-map-detail.py` is an independent frontend export. It reads
only the original GeoPackage, clips to the existing visual box and writes only
the requested output directory (default `web/public/map/detail`). It does not
import the ML loader or read/write listings, training tables or `places.parquet`.

Exported display coverage remains **19.742–19.892 longitude, 41.2665–41.3775
latitude**. The existing coarse roads/water/parks files are unchanged.

| Exported source geometry | Features within the display boundary |
| --- | ---: |
| Roads | 30,942 |
| Building footprints | 51,709 |
| Parks, grass and recreation areas | 988 |
| Water areas and waterways | 483 |

There are **1,759 point labels** and **144 merged major-road name geometries**.
Names come directly from nonempty source `name` fields, including Albanian
characters. Nearby duplicate point names are suppressed. Street names follow
road geometry. Labels use MapLibre symbol layers with priorities, collision
detection and text halos, above the prediction overlay.

The export includes named places, administrative districts, parks, water, squares,
landmarks, public institutions, places of worship and named buildings. All queried
source layers were available. Coverage still reflects what the supplied OSM file
actually contains: unnamed streets/buildings remain unnamed, and no unrecorded
name, footprint, height or live update is invented. Buildings are flat footprints,
not fabricated 3D models.

## Genuine progressive detail

| Zoom | Display |
| --- | --- |
| 11–12 | Existing overview geometry, main places/districts, major parks/lakes; major road names from zoom 12 |
| 13–14 | More districts/landmarks; viewport detail loads from 14, including secondary roads and names |
| 15–16 | Residential/service streets and names, then paths, smaller named public institutions |
| 17–19 | Source building footprints and names, detailed local streets and paths |

The new geometry is simplified by only **0.4m**, compared with the existing 3m
overview export, and rounded to six decimal places. MapLibre's detail source uses
zero additional simplification tolerance and supports zoom 19. This reveals
previously absent features and additional vertices rather than scaling the old
geometry alone.

Adaptive clipping produces **19 local GeoJSON chunks**, each below the existing
3,000,000-byte file limit (largest approximately 2.8MB). The detail directory is
approximately **21.6MB total**. Chunks intersecting the current viewport are fetched
only from zoom 14 and cached for that mounted map. Overview does not download them.
There is no new vector tile service or provider. The larger offline asset set is
the cost of retaining the available building and street detail.

The overview stays available while a detail request is pending or fails. Obsolete
requests are cancelled. Readiness waits for MapLibre's asynchronous source update
and tile rendering; hiding the overview before that stage caused blank street
views during development and was corrected. Failure has an explicit retry action.

Map labels use the existing installed Geist Regular font, copied locally with its
licence. No font service, glyph service or new dependency is introduced. Headings
and the rest of the app keep their existing typography.

## Reproduce and review

From the repository root, in PowerShell:

```powershell
.venv\Scripts\python.exe web/scripts/export-map-detail.py C:\Users\sara\Downloads\albania.gpkg
.venv\Scripts\python.exe start.py
```

Open `/map` on the local frontend. Use light/dark themes and desktop/mobile widths.
Zoom with the wheel, buttons and touch; pan in every direction; check the boundaries
and Reset view. At zoom 15, inspect actual named streets around Lana and Parku Rinia;
at 18–19, inspect footprints around Rruga Brigada VIII. Click a hexagon, close and
reopen it, switch layers, use Show as list, and follow Test my flat here. Money
and flat details must remain intact. No geographic export is needed just to preview
the checked-in assets.

## Verification

- Python: `pytest tests/test_map_detail.py tests/test_map.py tests/test_schemas.py -q`
  passed **48 tests**. Synthetic GeoPackage fixtures cover Unicode source names,
  actual footprints, clipping, deterministic output, missing-layer reporting,
  adaptive splitting, size limits and unchanged source/sentinel files.
- Ruff lint and formatting passed, including the explicitly checked frontend
  Python exporter (the project's default Ruff configuration excludes `web`).
- Frontend lint, TypeScript, **207 unit tests** and the production build passed.
  The existing warning about the unrelated `C:\Users\sara\package-lock.json`
  remains; dependency/configuration files were not changed.
- A broader browser check caught the zoom indicator's implicit live-status role
  conflicting with existing loading-state assertions. It was corrected to a
  labelled meter; no regression assertion was weakened.
- The complete browser regression run passed **96/96** scenarios across desktop
  1280×900, tablet 768×1024 and mobile 375×812, in light and dark modes. It covered
  selection, ranges, source/example labels, warnings, layer/legend changes, keyboard
  list sorting, preserved private state, Simulator navigation, failure/retry, theme
  changes, missing WebGL, zoom limits and offline-only requests.
- After that run, the overview fallback was also retained during movement at
  detailed zoom, and the geographic navigation scenario was extended to pan at
  zoom 15. The focused final geographic rerun is recorded below.

Final rerun: **18/18 geographic scenarios passed** in all six screen/theme
combinations, including panning at street zoom, mobile pinch/drag, local retry,
offline-only requests, selection and stable screenshots at maximum zoom. Frontend
lint, type checking, all 207 unit tests and the production build also passed after
the final implementation edits. All 30 review captures were refreshed; the local
production server used for these checks was stopped afterwards.

Browser commands, from `web/` with the production build served on port 3100:

```text
npx playwright test e2e/map-geography.spec.ts e2e/map.spec.ts e2e/map-visual.spec.ts e2e/hexagon-details.spec.ts --workers=2
npx playwright test e2e/map-geography.spec.ts --workers=2
```

The browser scenarios use the repository's clearly labelled **Example data** API
fixtures. Geographic geometry and names in their screenshots are the actual local
OSM exports; the example prediction colours/counts are not presented as real results.

## Visual review captures

Actual browser renders were inspected at overview, street, building and maximum
zoom, including the branded selection and mobile details sheet. The captures
show additional named streets and real footprints that are absent from overview.
These are browser-emulated device sizes, not a physical-device field test.

| Theme and screen | Overview | Streets | Buildings | Maximum zoom |
| --- | --- | --- | --- | --- |
| Desktop light | [View](../screenshots/map-geography/desktop-light-overview.png) | [View](../screenshots/map-geography/desktop-light-streets.png) | [View](../screenshots/map-geography/desktop-light-buildings.png) | [View](../screenshots/map-geography/desktop-light-maximum.png) |
| Desktop dark | [View](../screenshots/map-geography/desktop-dark-overview.png) | [View](../screenshots/map-geography/desktop-dark-streets.png) | [View](../screenshots/map-geography/desktop-dark-buildings.png) | [View](../screenshots/map-geography/desktop-dark-maximum.png) |
| Mobile light | [View](../screenshots/map-geography/mobile-light-overview.png) | [View](../screenshots/map-geography/mobile-light-streets.png) | [View](../screenshots/map-geography/mobile-light-buildings.png) | [View](../screenshots/map-geography/mobile-light-maximum.png) |
| Mobile dark | [View](../screenshots/map-geography/mobile-dark-overview.png) | [View](../screenshots/map-geography/mobile-dark-streets.png) | [View](../screenshots/map-geography/mobile-dark-buildings.png) | [View](../screenshots/map-geography/mobile-dark-maximum.png) |
| Tablet light | [View](../screenshots/map-geography/tablet-light-overview.png) | [View](../screenshots/map-geography/tablet-light-streets.png) | [View](../screenshots/map-geography/tablet-light-buildings.png) | [View](../screenshots/map-geography/tablet-light-maximum.png) |
| Tablet dark | [View](../screenshots/map-geography/tablet-dark-overview.png) | [View](../screenshots/map-geography/tablet-dark-streets.png) | [View](../screenshots/map-geography/tablet-dark-buildings.png) | [View](../screenshots/map-geography/tablet-dark-maximum.png) |

Selection captures use the matching `*-selection.png` filenames in the same folder.
Historical captures overwritten by old regression tests were restored; only the
new review folder is included in this change.

## Files

- `web/components/app/hexagon-map.tsx`: interaction, incremental loading and controls.
- `web/lib/map-style.ts`: theme-aware layer ordering, label placement and zoom detail.
- `web/lib/map-detail.ts`: viewport selection, local fetching, cancellation and cache.
- `web/lib/map-view.ts`: display maximum zoom only.
- `web/app/globals.css`: map-only semantic colours.
- `web/scripts/export-map-detail.py`: independent, reproducible OSM display export.
- `web/public/map/detail/`: manifest, labels and 19 detailed geographic chunks.
- `web/public/map/Geist-Regular.woff2` and `Geist-LICENSE.txt`: existing local font.
- `tests/test_map_detail.py`, `web/lib/map-detail.test.ts`, and
  `web/e2e/map-geography.spec.ts`: export, style, loading and interaction tests.
- This note and `docs/screenshots/map-geography/`: review documentation and captures.

## Protected implementations

Direct Git comparisons confirm no changes to API contracts/implementations, ML
code (including `ml/load.py` and `MARGIN_METRES`), models, training datasets,
`places.parquet`, hexagon data, `DRAWN_MAP`, pin schemas, financial calculations,
generated API types, or the original coarse map exports. No real ML data pipeline
was rerun. Shpetim's Tasks 40–42 and the primary `places.parquet` boundary regression
test are unchanged. The complementary original-boundary checks and Windows
newline compatibility fix are also unchanged. Existing frontend implementations
outside the map remain intact; existing stashes are untouched.
