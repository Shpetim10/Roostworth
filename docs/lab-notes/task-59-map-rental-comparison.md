# Task 59 — Map layer: Airbnb or long-term

29 December 2026. Work began on `feature/map-rental-comparison` in a separate
worktree from fetched main `161b570`, preserving the uncommitted Task 58 work and
both existing stashes. Tasks 29, 32 and 56 and the real Task 42 grid implementation
were verified in source. The user's later instructions authorize committing,
pushing and merging Tasks 58/59 after verification.

## Implementation

- Added **Airbnb or long-term** to the existing layer selector, canvas and
  accessible list. `mapRental()` composes `profitFromIncome()`, `rentProfit()`
  and `profitDifference()` from `finance.ts`; it does not redefine any formula.
- Uses the API's calibrated `income` range and each cell's actual `typical_rent`,
  with shared `yearlyCosts` and `ownerCosts`. The existing default owner cost is
  used when absent. Purchase price and a user's rent at another location do not
  change the area comparison. Unknown Airbnb costs require explicit entry;
  zero is valid. Costs never enter prediction requests or URLs.
- The new layer disappears when all reference rents are missing. Individual
  unavailable cells have no comparison fill, remain selectable and explain why
  a result is unavailable. Missing references never become fabricated rents.
- The seven exact light/dark colours are CSS variables. Fixed **display-only**
  cutoffs are −€3,000, −€1,000, −€100, +€100, +€1,000 and +€3,000 per year.
  The middle band includes both ±€100 endpoints. These are explicit visual
  categories for “approximately equal”, not new financial assumptions or changes
  to any existing layer's classification thresholds.
- Selected-area details show both annual net profits, their signed difference,
  the likely winner and calibrated income-derived bounds. Source labels separate
  model income, asking-rent references, entered costs and calculated results.
  The rent scalar has no supplied interval; difference bounds only reflect the
  model income range. Overlapping outcomes and two-loss comparisons are explained.
- Cost changes update the current cell colours/details without refetching model
  predictions or resetting the map. The comparison column supports keyboard
  sorting and textual winners, including unavailable results.
- All legends use 12px padding, 10px bars, compact exact numeric labels and a
  compact hatching row. Full original numeric descriptions remain accessible.
  EUR/year, EUR/month, EUR/night or shares retain their original meaning. The
  seven-step scale labels long-term, neutral and Airbnb outcomes without relying
  on colour alone. No prediction thresholds or warnings changed.

## Follow-up: full-width viewport

The user's later viewport instruction supersedes the earlier fixed desktop 11.3
zoom requirement. The previous square/max-width frame is removed. A ResizeObserver
measures the entire available content width, derives the required height from
**all H3 polygon vertices**, and uses the unchanged offline basemap bounds to
choose the lowest coverage-filling scale. The page can scroll normally when the
map is taller than the screen. No geographic files are expanded or regenerated.

Initial view, minimum zoom and Reset use the same complete-area camera. A single
resize path distinguishes user navigation from layout changes, preventing a stale
mobile zoom from cropping northern/southern cells. Actual user zoom/pan is retained
when resizing after navigation. Maximum zoom, wheel sensitivity, drag, pinch,
labels, dots, selection and reset controls remain in place.

The real API browser review passed in light/dark at 1280×900 and 375×812, with
`example=false`, model version `b1f111f`, all 67 cells and 257 rounded listing dots:

- Desktop inner map: 958×692, initial/minimum zoom 12.137512, smallest polygon
  margin 40.29px.
- Mobile inner map: 341×256, initial/minimum zoom 10.647258, smallest polygon
  margin 19.18px.
- Reset and resize preserve full polygon visibility and existing basemap bounds.
  Synthetic wheel pan, diagonal pan, cursor-focused Ctrl+wheel zoom, dragging,
  mobile pinch and two-finger pan were checked. Focal-point error was below 0.3px.
- Physical trackpad/touchscreen hardware is unavailable; native touch gestures
  were emulated in Chrome. Small native touch-coordinate zoom drift is allowed
  in the manual check (less than 0.02 zoom levels); wheel panning retains zoom.

## Verification

Before integration: lint, strict TypeScript, production build and **237 unit tests**
passed. The unit suite includes the existing complete MapLibre style validator,
25 new financial-layer cases, exact palette/band boundaries, missing/zero/negative
inputs, geometry preservation and responsive framing from 288px to 1920px.

After integration with Task 58 and fetched main `d978204`, lint, strict TypeScript,
the production build and **260/260 unit tests across 12 files** passed. The incoming
Task 44 implementation and its added map helpers/tests merged automatically and
were preserved.

All **396 distinct browser scenarios** now have successful final coverage, with
no skipped scenarios. This is coverage across runs, not a claim of one uninterrupted
396/396 execution: the first five configurations completed in the full run, with
327/330 passing and three outdated loading/font assertions identified. The sixth
configuration was interrupted by system suspension and memory pressure. The two
corrected files then passed **60/60** in all six configurations with one worker
(6.4 minutes), and the other tablet-dark cases passed **56/56** (3.6 minutes).

The loading assertions now target the prediction region and explicitly require
its busy state, rather than accidentally matching the independent stress status.
The font assertion still requires the actual local font response, after zooming
into the unchanged label layers' supported zoom. Neither assertion was removed,
and no production Simulator or geographic-label behaviour was altered.

Measured against the previous production build with the same real predictions:
desktop legends are **43.3–47.0% shorter** (100px for predicted layers, 80.375px
for rent); at 375px they are **40.7–49.4% shorter**. Labels retain exact values,
not rounded replacements. The two strategy labels stay at opposite ends on
mobile, with a centred, naturally wrapping neutral description.

Review screenshots and camera/legend measurement reports are kept separately
from geographic assets. `task-59/` contains labelled-fixture browser legend
captures; `task-59-viewport/` contains real-API map reviews. Historical screenshots
regenerated by regression tests are restored rather than overwriting earlier work.

The full Python suite passed **399/399** in 17m34s, including the unchanged
places-based pin-boundary regression, outside-map rejection, Windows map tests,
live-grid/rent integration and upstream similar-listing checks. No test was
skipped or weakened. On this Windows computer the shared pytest temp/cache has
an ACL problem, so the final run used a fresh GUID temp directory and
`-p no:cacheprovider`; OMP/OpenBLAS/MKL/NumExpr and joblib CPU budgets were set to
one to avoid memory pressure. These are execution settings, not source changes.
Earlier resource-limited runs were interrupted, not represented as passes.
`ruff check .` passed and `ruff format --check .` reported 113 formatted files.

The final protected-path diff against fetched `origin/main` is empty for APIs,
contracts, ML, datasets, model files, Python tests, geographic assets, shared flat/
pin state and existing wheel-gesture logic. Task 44's production implementation
also remains unchanged. Task 18's stash (`5cf3f61`) and the other existing stash
are untouched. Commits use the user's configured Git identity, without an
assistant co-author.

## Changed files

- `web/lib/map-rental.ts`, `map-rental.test.ts`: existing financial engine
  composition and seven-band display categories with boundary coverage.
- `web/lib/map.ts`, `map.test.ts`: additional selectable layer, preserving
  the original four layers and upstream Task 44 helpers/tests.
- `web/lib/map-style.ts`, `web/app/globals.css`: the exact seven-colour palettes
  and a transparent comparison fill when data is unavailable.
- `web/components/app/income-map.tsx`, `hexagon-map.tsx`: shared-cost updates,
  compact legends and responsive full-width framing.
- `web/components/app/map-rental-details.tsx`, `hexagon-details.tsx`,
  `hexagon-list.tsx`: sourced profits, ranges, textual outcomes and keyboard sort.
- `web/lib/map-view.ts`, `map-view.test.ts`: coverage-aware display zoom and
  height, reading complete H3 bounds without altering geometry.
- `web/e2e/map-rental.spec.ts`, `map-viewport.spec.ts`: new interaction/privacy
  and complete-polygon framing tests in all six viewport/theme configurations.
- `web/e2e/map.spec.ts`, `map-visual.spec.ts`: compact-label expectations preserve
  full accessible original thresholds; WebGL painting gets an explicit wait.
- `web/e2e/map-geography.spec.ts`, `simulator-results.spec.ts`: the font/loading
  assertions described above; no changes to production code for these checks.
- This note, `task-59-viewport-checks.json`, `task-59-legend-measurements.json`,
  and review captures under `docs/screenshots/task-59*/`.

## Manual review

Start the existing services with `.venv/Scripts/python.exe start.py` from the main
repository and open `/map`. Enter yearly Airbnb costs under **Your money** (zero
is allowed), then choose **Airbnb or long-term**. Select a cell or use **Show as
list**. Read the two net profits, signed difference, range and sources. Change
costs; verify the selected comparison changes without another prediction request.
Use **Test my flat here** and check that the four Simulator results appear with
the same property details and private financial inputs. Try all original layers,
both themes, 375px width, minimum/maximum zoom, Reset and ordinary page scrolling.

Task 59 does not change financial formulas, Tasks 40–42, APIs, ML/data, pin
validation, prediction/H3 coverage, OSM assets or the protected Python regression
tests. Task 58 is integrated separately with its additive presentation helper.

## Local data limitation

There is no missing backend dependency for Tasks 58/59: real prediction and rent
responses were reviewed. The separate upstream Task 44 `/similar` service needs
the private `data/processed/features.parquet`, which is absent on this computer.
Its existing 503 handling and implementation are preserved. No listing dataset is
regenerated, and no mock is substituted in production; the team must supply that
existing private artifact to use the real similar-listing table locally.
