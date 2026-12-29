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

Final combined browser regression counts, legend height measurements and the
protected-path audit will be recorded after integrating the approved Task 58 and
latest main. Review screenshots are kept separately from geographic assets.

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
