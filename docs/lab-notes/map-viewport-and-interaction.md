# Map viewport and interaction

29 December 2026. Continued on `feature/map-geographic-detail`, fast-forwarded to
the already integrated main at `3636440`. No existing work or stashes were removed.
The user subsequently approved committing, pushing and merging these completed
viewport/interaction changes on 29 December 2026.

The later full-width rectangular-layout request is **not implemented** in this
change. A browser-only preview with real predictions expanded a 402px-wide frame
to 958px at unchanged height. MapLibre's existing coverage constraint increased
actual zoom from 11.2871 to 12.1327 and clipped the outer cells vertically. At zoom
11.3 the unchanged offline geographic extent is only about 538px wide, so filling
958px with geographic detail at that scale requires wider basemap data or accepting
areas without detail. Neither exception was selected. No source edit from that
preview is included here.

## Camera and frame

The old minimum zoom used the larger of the horizontal/vertical basemap-cover
scales. In a wide, short frame it overrode the fitted camera and cut off prediction
hexagons. A full prediction view and a fully covered offline basemap cannot both
fit an arbitrarily wide or tall frame with these existing geographic bounds.

The map now uses a responsive square frame, capped at 80 small viewport-height
units. At 1280×900 this gives roughly 720×720 instead of 960×540. On phones it
uses the available content width. It therefore fits the geographic coverage rather
than forcing a higher minimum zoom or exposing unsupported basemap areas.

Camera bounds are computed from **all boundary vertices of the H3 IDs returned by
the existing API**. This reads the existing geometry to frame it; it does not
construct new prediction cells, change their resolution, filter them or alter pins.
Until data arrives, the existing display home box is the fallback.

- Fit zoom uses the limiting dimension of the actual container, with balanced
  18–40px responsive padding.
- Minimum zoom is 0.2 levels below the fitted home camera, leaving limited extra
  context and room to pan. MapLibre still constrains the viewport to the unchanged
  offline coverage.
- Reset fits the complete API hexagon area, including its outer vertices.
- Resize recalculates padding, minimum zoom and the home camera. A user already
  exploring at a closer zoom retains that zoom and position, subject to coverage.
- Updates to prices for the same set of cells do not reset the camera. Camera
  configuration is separate from selection handlers and observes real frame size.

## Gestures

- Unmodified wheel/trackpad deltas pan horizontally, vertically or diagonally.
- Ctrl+wheel zooms around the cursor. Browsers' standard Ctrl+wheel encoding of
  precision-trackpad pinch uses the same path. Line/page delta units are normalized.
- Camera updates are batched to one per animation frame. A modifier change cannot
  reinterpret pending pan deltas as zoom. Default browser wheel actions are
  prevented only inside the map frame; normal outside scrolling remains available.
- Native MapLibre single-finger dragging and two-finger pan/pinch remain enabled;
  rotation and pitch remain disabled. Grab/grabbing cursors follow dragging.
- Double-click/double-tap zoom shortcuts are disabled. MapLibre's associated
  two-finger tap recognizer otherwise interprets a short two-finger pan as a tap
  and zooms out by one level. Buttons, Ctrl+wheel and pinch remain the zoom controls.
- Dragging and multi-touch gestures cannot select a hexagon accidentally. A normal
  subsequent click can still select one and open the existing panel.
- Detailed geographic refreshes are debounced by 100ms after movement so that a
  wheel burst does not repeatedly cancel/refetch the same local chunks.

Colours, dark/light themes, labels, fonts, legend, selection styling, dots and
warning patterns are unchanged.

## Real API and browser verification

The existing local API was reused; no demo mode or fixture replacement was added.
Its real `/predict-grid` response reported `example=false`, model version
`b1f111f`, 67 cells and 257 rounded apartment positions. Counts describe the
currently installed model; they are not hardcoded in the implementation.

The rendered map was opened in Chrome through Playwright. A temporary read-only
diagnostic inspected the mounted MapLibre camera and projected every actual API
polygon vertex into the canvas. It did not install a production debugging global
or modify the response. Review captures are in `docs/screenshots/map-viewport/`.
Camera measurements are recorded in [map-viewport-checks.json](map-viewport-checks.json).
All four live contexts completed successfully: desktop/mobile, light/dark. No
JavaScript page errors occurred. Outside-map wheel scrolling moved the page;
inside-map wheel and Ctrl+wheel left page scroll and browser scale unchanged.

The desktop measurements showed home zoom **12.1239**, minimum **11.9239**, and
all vertices inside the canvas. Home margins were approximately 39–56px; minimum
zoom margins were approximately 81–95px. Cursor-focused Ctrl+wheel preserved its
geographic anchor to within approximately 0.26px.

On the 341px mobile canvas, home zoom was **11.0496**, minimum **10.8496**.
Home margins were approximately 19–27px and minimum margins 38–45px. The focal
zoom anchor stayed within 0.28px. All 67 actual API polygons fit before and after
resizing in every context. Mobile native-touch emulation verified pinch in/out
and diagonal two-finger translation without a zoom change. Mouse dragging had
grab/grabbing cursors and did not open details; a subsequent normal click did.

Review captures: [desktop light](../screenshots/map-viewport/desktop-light-initial.png),
[desktop dark](../screenshots/map-viewport/desktop-dark-initial.png),
[mobile light](../screenshots/map-viewport/mobile-light-initial.png),
[mobile dark at minimum](../screenshots/map-viewport/mobile-dark-minimum.png).

The first long browser run was interrupted by a host suspend/resume interval and
produced timeouts; it is not treated as a successful run. A live verification also
caught the short two-finger pan/tap conflict described above, which was fixed
rather than weakening the no-zoom-during-pan assertion.

The first complete regression run passed 93/96 scenarios. Two test helpers needed
correction: recovery was enabled before the final debounced camera request had
failed (two mobile timeouts), and a colour detector counted the burgundy error
button over the canvas as hexagon fill (one dark-mobile failure). The retry
scenario now awaits the actual final failed response before enabling recovery.
An initial colour-only filter did not solve the UI overlap and was discarded.
The pixel helper now masks the error alert and retry button in the test screenshot;
it still measures the exposed map using the original colour rule and unchanged
presence/absence thresholds. A second full run passed 94/96: recovery passed in
all layouts, while the overlap assertion and a desktop-dark rendering wait failed.
The latter trace showed an unfinished canvas at the old 5-second deadline. Its
colour-presence poll now allows 20 seconds for rendering, with the same assertion.
No tests were skipped. The affected map suite subsequently passed **48/48** across
all six projects. The other 48 details/list/navigation/geography/legend scenarios
had passed in the complete run and were not modified by these final test fixes.

**Physical-device limitation:** there is no physical laptop trackpad or touchscreen
available to this agent. Wheel/Ctrl-wheel/diagonal deltas and native touch pinch,
single-finger drag and two-finger pan are browser/CDP emulations. They verify the
browser paths but cannot certify every OS, touchpad driver or physical device.

## Checks

- `npm run lint`, `npm run typecheck`, `npm test` (212 tests) and `npm run build`.
- `ruff check .` and `ruff format --check .`.
- `pytest tests/test_schemas.py tests/test_map.py -q`: 46 passed; these protected
  regression files were not edited.
- Full browser command: `npx playwright test e2e/hexagon-details.spec.ts
  e2e/map-visual.spec.ts e2e/map-geography.spec.ts e2e/map.spec.ts --workers=2`.
  Last complete run: 94 passed, 2 failed as described above; all 48 scenarios outside
  `map.spec.ts` passed. After correcting that test file, its complete focused rerun
  (`npx playwright test e2e/map.spec.ts --workers=2`) passed 48/48 in 2.8 minutes.
  This covers all 96 scenarios across the final relevant runs; it is not represented
  as a single uninterrupted 96/96 run.
- Four additional live-API browser reviews passed with actual model results,
  including camera bounds, both wheel axes, diagonal pan, cursor-focused zoom,
  minimum-zoom pan, reset, resize, drag guards, selection and page scrolling.
- The existing Next.js warning about `C:\Users\sara\package-lock.json` remains;
  no dependency or build configuration was changed.

## Scope audit

Changed implementation files: `web/components/app/hexagon-map.tsx` (camera and
gestures), `web/components/app/income-map.tsx` (map frame class only),
`web/lib/map-view.ts` (display framing) and new `web/lib/map-wheel.ts` (wheel
interaction). Tests: `web/lib/map-view.test.ts`, new `web/lib/map-wheel.test.ts`,
and `web/e2e/map-geography.spec.ts` plus the colour detector in
`web/e2e/map.spec.ts`. Documentation and
new review captures are separate from geographic assets.

Final Git comparisons are empty for `api/`, `ml/`, `data/`, `models/`, training
scripts, shared prediction and pin schemas, H3 rendering in `web/lib/map.ts`,
financial formulas, API types, the recently integrated Python map-boundary tests,
`web/public/map/` and all OSM export scripts. No source GeoPackage or geographic
asset is regenerated. Tasks 40, 41 and 42 remain unchanged in their entirety.

To review locally, start the existing services with
`.venv\Scripts\python.exe start.py` from the root and open `/map`. Check initial
and minimum views, pan in each direction, try Ctrl+wheel and pinch at a point away
from coverage edges, then Reset. Resize at home and while zoomed in. Select a cell,
use Show as list, and follow Test my flat here. Also try the actual physical
trackpad/touchscreen gestures that could only be emulated here.
