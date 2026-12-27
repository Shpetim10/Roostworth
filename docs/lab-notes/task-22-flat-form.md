# Task 22: reusable flat form

Work is on `feature/flat-form`, fast-forwarded to local main `8d1f21f` before implementation. Shpetim's
Tasks 18 and 21 and the tested Task 56 integration are retained. The previous Task 18 stash is untouched.
No commit, push or merge into main was made for this task.

## Implementation

- `web/components/app/flat-form.tsx` is the shared client component on Map and Simulator. The pages
  remain server components and provide Suspense boundaries for Task 21's `useSearchParams` hook.
  The Map form sits above the future map; the Simulator form sits on the left on large screens.
- Bedrooms, guests, beds, bathrooms and six main amenities are always visible. More details expands
  minimum stay, cleaning fee and the other 24 contract amenities. The guest-capacity slider and text
  field edit the same value. Zero bedrooms is labelled Studio.
- `flat-amenities.tsx` keeps the typed amenity labels separate. `flat-number-field.tsx` holds only an
  editable text draft and validates with the existing Zod field schema before publishing a change.
  Invalid drafts show a sentence below their input, with `aria-invalid`, `aria-describedby` and an
  alert; they leave the last valid shared value intact. Blank optional fields become null.
- The Your money section uses `useMoney()` and its existing schema for purchase price, yearly costs
  and own monthly rent. Both form sections carry the existing You entered source label. Inputs do
  not have form submission names; Enter is prevented from submitting the form. No financial amount
  is added to a URL, request or log. Unavailable browser storage retains Task 21's in-memory fallback.
- No new property schema or state provider was introduced. `web/lib/flat.ts`, `flat-provider.tsx`,
  generated API types, backend contracts and reference files are unchanged. Editable numbers retain
  their full precision; there are no calculated currency outputs to format or round in this task.
- On widths below 768 px the form is replaced by an apartment-summary button and a full-width,
  scrollable shadcn Sheet. Done and Escape close it, focus stays inside it and returns to the trigger.
  The existing sidebar Sheet remains independent of the form Sheet.
- The existing semantic palette, offline fonts, theme switch and app shell are reused. Page headings
  use DM Serif Display at 24/26 px; form text uses Geist at 14 px, helper/error text 12.5 px. Inputs
  use tabular figures. At tablet widths the Map form sections stack to preserve readable controls.
- Added the missing Collapsible UI wrapper around the already-installed Base UI primitive, matching
  the project's shadcn/Base UI conventions. No existing `components/ui` file was modified, and no
  runtime dependency was added.

## Files

Created:

- `web/components/app/flat-form.tsx`
- `web/components/app/flat-number-field.tsx`
- `web/components/app/flat-amenities.tsx`
- `web/components/ui/collapsible.tsx`
- `web/e2e/flat-form.spec.ts`
- `web/playwright.config.ts`
- `web/vitest.config.mts` (keeps Playwright tests out of the Vitest run)
- This note and PNG captures in `docs/screenshots/task-22/`.

Modified: `web/app/(app)/map/page.tsx`, `web/app/(app)/simulate/page.tsx`, and `web/package.json`
(adds only the `test:e2e` script).

## Verification

Verified on Windows with Node 24.11.0, installed Google Chrome, and Python 3.14.6:

- `npm run lint`, `npm run typecheck` and `npm run build`: passed. The existing external-lockfile
  warning is emitted by Next.js; the build succeeds.
- `npm test`: 45 passed, 5 existing TODOs in one skipped file.
- Playwright: all 42 scenarios passed across the full run and final focused rerun. The full run
  recorded 40 passed and two desktop-light reload timeouts while the Python model tests were also
  consuming CPU. After stopping that parallel workload, `npm run test:e2e -- --last-failed` passed
  both remaining cases in 21.3 seconds. No timeout limit, assertion or test was weakened or skipped.
  A separate complete mobile run also passed all 14 cases.
- Visually inspected light/dark desktop and phone captures and the tablet layout. Twenty PNGs
  cover both routes at all three widths, plus closed and scrolled phone Sheets. No horizontal
  overflow was found; the money fields are reachable by scrolling inside the Sheet.
- `ruff check .`, `ruff format --check .` and `git diff --check`: passed.
- Backend regression suite: 219 passed, 1 failed in 190.06 seconds. The only failure is the known
  Windows `tests/test_map.py::test_smallest_road_types_are_dropped_first`: the on-disk CRLF length
  differs from the in-memory text length. Backend, map code, tests and shared-state files are
  unchanged from local main. The complete Python suite is therefore not green; no unrelated fix
  or test change is included in Task 22.

The first concurrent Python run was interrupted to remove machine contention with browser tests.
The backend rerun limits numerical worker threads only in the test process; model settings and
project configuration are unchanged.

The seven Playwright scenarios run at 375, 768 and 1280 px, each in light and dark system themes.
They cover valid edits and all amenities; invalid drafts; cross-page state, reload, Back and copied
addresses; financial privacy and persistence; keyboard controls, focus trapping and Sheet closure;
share fragments and unavailable storage; and screenshots without horizontal overflow.

Initial test failures exposed test synchronization issues with Next.js's cached hidden pages,
mobile hydration and the two independently named dialogs. Tests now query visible accessible
controls, await the destination heading and target the form dialog by name. Checkbox assertions
wait for the existing URL state to update. No assertions were weakened or skipped.

## Preview and repeat the checks

From `web/`:

```powershell
npm run dev
# Open http://localhost:3000/map or http://localhost:3000/simulate
```

Both screens and the form work without the Python service. For the normal combined launcher, run
`python start.py` from the repository root.

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Playwright starts the production build on port 3100 (or reuses an existing server there). This machine
uses its installed Google Chrome. To use another installed Playwright channel, set, for example,
`$env:PLAYWRIGHT_CHANNEL = 'msedge'`. For bundled Chromium, install it with
`npx playwright install chromium` and set `$env:PLAYWRIGHT_CHANNEL = 'chromium'`.
Production builds must be refreshed after code changes before running these browser tests.
Screenshots are regenerated by the visual scenario, including phone views with the Sheet open,
scrolled to the financial fields, and closed.

## Scope and review

The existing map/results placeholders remain. Pin information already in the shared state is
preserved when editing; interactive pin placement belongs to the later map task. Floor area and
rent-specific features belong to RentRequest rather than Flat and are deferred to Task 57.
Professional management stays null under the frozen decision. Owner costs remain in the existing
money state, without adding a new field beyond Task 22's three requested financial inputs.

Predictions, rent API integration, charts and finance calculations are not part of this change.
Visual and keyboard checks do not replace a full manual screen-reader/WCAG audit. Review with an
actual phone and assistive technology before release. No unrelated existing TODO tests were filled in.
