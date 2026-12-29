# Task 57 — “Estimate it for me”

28 December 2026. Branch: `feature/rent-estimate-ui`, from updated `main` at
`06f81ea`. The working tree was clean before branching. Existing stashes were
left untouched. Tasks 43, 45 and 56 are present.

## Scope check

Task 39 in `docs/plan.md` requires a recorded go/no-go decision and can remove
Tasks 57 and 58. No decision removing Task 57 is recorded in `docs/decisions.md`.
This implements the explicitly requested Task 57; it does not decide Task 39,
claim that its pass marks were met, or implement Task 58.

## Implementation

- Added a collapsed **Estimate it for me** option inside the existing long-term
  rental comparison on `/simulate`. Both transparency sentences remain visible
  even while the option is closed.
- The shared flat's bedrooms determine Studio, 1+1, 2+1 or 3+1. Four or more
  bedrooms show an explanation and disable estimation; manual rent remains usable.
  The existing Simulator location guard handles a missing pin.
- Optional floor area accepts 10–500 m², including decimals. All 15 reference
  features are labelled and grouped into Condition, Building, Bathrooms, and
  Facilities and surroundings. Selecting an opposite replaces only that paired
  selection. The five pairs match `RentRequest`; unfurnished and newly renovated
  may coexist.
- `web/lib/rent-estimate.ts` derives types from the generated API types and
  validates requests and responses with Zod. Requests use the existing proxy to
  POST `/rent-estimate` with exactly `type`, `m2`, `pin` and `features`. No money,
  financial provenance, unrelated flat fields or financial calculations are sent.
  No reference coefficients or backend rental formula are implemented in the UI.
- A NumberCard displays the returned likely rent, low/high reference range,
  selected cluster, date, version and **Reference estimate** source. Every returned
  step displays its label, factor and rent. Horizontal bars show actual returned
  other-cluster values, ranges and all zone names, with readable text independent
  of colour. Example responses retain **Example data** indicators.
- **Use this rent** explicitly applies the unrounded likely amount through the
  shared money store. Existing finance functions update tenant profit, annual
  return, payback, difference and break-even. The active stress scenario and all
  other money fields remain unchanged. Fetching, editing or receiving an estimate
  alone never overwrites the current monthly rent.
- Private provenance is stored separately as `roostworth-rent-source`, associated
  with the matching amount. It distinguishes entered/reference/example-reference
  rent across reloads and navigation, without changing the public Flat, Money
  schema, API contract or share-link format. Editing either existing rent input
  clears reference provenance, including an edit to the same amount. Storage events
  synchronize tabs; unavailable storage is handled on a best-effort basis.
  Example-derived comparison and investment sections stay labelled after reload.
- Loading, retryable failures, API `no_estimate`, invalid response shapes and
  invalid drafts have explicit states. Input changes hide results immediately and
  abort obsolete requests; changing back cannot revive a cancelled loading state.
  Errors never reflect arbitrary server messages. Requests have a timeout.
- Uses installed shadcn/ui controls, semantic theme classes, existing section
  typography, tabular numbers, labelled fieldsets and 44px button/checkbox label
  targets. No dependencies, global styles or unrelated pages were changed.

## Verification

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm test`: **202 passed**, across eight files (40 new rent-estimate checks).
- `npm run build`: passed. Next.js reports the pre-existing warning about an
  external `C:\Users\sara\package-lock.json`; no dependency or configuration change
  was needed.
- Existing real `/rent-estimate` endpoint smoke-tested with FastAPI TestClient:
  HTTP 200, validated `RentAnswer`, `example=false`, cluster B, five calculation
  steps and four other clusters. This exercised the existing reference estimator,
  without changing it or opening any training/test dataset.
- Browser verification: **102 distinct scenarios passed across the combined runs**:
  36 new rent-estimate scenarios, 36 existing rental-comparison scenarios and 30
  existing stress-test scenarios. Each suite ran at desktop 1280×900, tablet
  768×1024 and mobile 375×812, in light and dark modes.
- The two-worker combined run had 100 passes and two desktop-light setup timeouts
  while the page was still loading and other checks were running. Both failed
  scenarios passed with `--last-failed --workers=1` (2/2); they also passed in the
  initial isolated desktop smoke run. No product assertions were removed or
  weakened. On this Windows environment, Playwright's managed server teardown
  also stalled after that initial six-test smoke run. The final runs reused a
  separately started production server, which was stopped afterwards.
- Browser tests intercept the official API fixtures; these are explicitly
  labelled example data, with test-only mutations for error handling. They do not
  substitute fabricated production estimates. The real endpoint was checked
  separately as described above.
- Six full-page captures in `docs/screenshots/task-57/` were inspected visually.
  Tests also assert no horizontal overflow, active theme, keyboard operation,
  touch target sizes, exact request bodies, explicit apply, persisted attribution,
  unchanged private fields and stress state, errors and obsolete responses.
- Formatting and `git diff --check` passed. Historic screenshots rewritten by
  existing regression tests were restored; only Task 57 captures are included.

Commands, from `web/`:

```text
npm run lint
npm run typecheck
npm test
npm run build
npm run start -- --hostname 127.0.0.1 --port 3100
# In another terminal:
npx playwright test e2e/rent-estimate.spec.ts e2e/rental-comparison.spec.ts e2e/stress-test.spec.ts --workers=2
npx playwright test --last-failed --workers=1
```

## Changed files

- New `web/lib/rent-estimate.ts`: public request/response validation, typed feature
  choices, type mapping, opposite-choice handling and API client.
- New `web/components/app/rent-estimate.tsx`: optional estimator and reference results.
- Updated `web/components/app/rental-comparison.tsx`: explicit apply, source and
  example attribution in existing comparison/investment sections.
- Updated `web/components/app/flat-provider.tsx`: private rent provenance and
  explicit reference-rent setter; existing shared schemas and money values preserved.
- New `web/lib/rent-estimate.test.ts` and `web/e2e/rent-estimate.spec.ts`.
- This lab note and six captures in `docs/screenshots/task-57/`.

## Manual verification

1. From the repository root, start the existing services with
   `.venv\Scripts\python.exe start.py` in PowerShell. Open the web application
   (normally `http://127.0.0.1:3000`). The existing backend must be running for live
   predictions and reference estimates.
2. Choose a supported location on the map, then **Test my flat here**. Alternatively
   open `/simulate?lat=41.327&lng=19.819`. Wait for the existing prediction and
   comparison sections to load. Enter purchase price, yearly costs and monthly rent.
3. In **Airbnb or a tenant**, open **Estimate it for me**. Check the derived type,
   enter optional area and choose features. Try opposite choices and invalid sizes.
4. Press **Get rent estimate**. Check the monthly amount/range, reference source,
   cluster, steps and zones. The current monthly rent should still be unchanged.
5. Activate a stress preset, then press **Use this rent**. Check the synchronized
   monthly rent, tenant profit/return/payback and comparison. Stress adjustments,
   purchase price and costs must remain intact. Edit rent manually and reload to
   check persistence and attribution.
6. Check light/dark mode at desktop, tablet and mobile widths. Tab through controls,
   use Space on features and Enter on buttons. Change inputs after requesting an
   estimate; the previous result and its apply button must disappear.
7. Select four or more bedrooms, remove the pin, and stop the backend to check the
   corresponding unsupported/location/service states. Inspect Network requests:
   `/api/rent-estimate` contains only the four public contract fields; money must
   not appear in requests or the URL query.

## Limits

- This is a reference estimate from published asking rents, not signed contracts
  and not a machine learning rent model. Its range comes unchanged from the API.
- Tenant financial calculations use the explicitly applied likely rent as one
  amount; no new tenant profit uncertainty range is manufactured.
- The option follows the existing Simulator lifecycle: it appears after the
  public Airbnb prediction succeeds. A new public prediction or reload resets
  temporary area/feature drafts and the displayed estimate. The applied amount and
  its source stay private in the browser. Share links retain their existing money
  format and do not transfer reference provenance.
- Model files, datasets, map coverage, backend, reference adjustments, API contracts
  and verified financial formulas are unchanged. Task 58 is not started.

## Integration into main — 29 December 2026

Integrated with the latest main at `db57003`, preserving its live prediction and
training implementations and saved models. Main now explicitly records the Task 39
decision to retain Tasks 57 and 58. Task 58 remains outside this implementation.

The initial merge combined the schema-test checks from both branches. Following
the request to use Shpetim's existing fix in `24c140d`, the final schema-test file
is restored exactly from `origin/main`; the duplicate local boundary-test changes
are not retained. The separate Windows newline correction in the road drop-order
test is retained: it measures serialized text using the exporter's existing units
without changing the drop-order assertions or exporter.

Main advanced to `40b829f` during validation. Its Task 42 implementation was
merged intact. API, ML, data, models, generated API types, Task 42 tests and
documentation, and finance formulas are identical to that upstream main. No
Task 42 implementation or test was replaced with a local version. Existing
stashes remain untouched.

Merge validation: Ruff and formatting passed; frontend lint, TypeScript, all 202
unit tests and the production build passed. Six explicit-apply browser scenarios
passed across desktop, tablet and mobile in both themes. The selected Python
integration suites (`test_schemas`, `test_map`, `test_rent`, `test_predict`) had 111
passes and one local latency benchmark failure. Its median was 0.64 seconds during
parallel checks and 0.59 seconds in an isolated rerun, against the unchanged 0.5
second laptop limit. That benchmark and the backend are unchanged from main; no
threshold was relaxed and no test was skipped to obtain a passing result. This
remains a local performance limitation, not a claim that every check passed.

After incorporating Task 42, TypeScript and all 202 frontend unit tests passed
again. The selected Python integration suites (`test_schemas`, `test_map`,
`test_rent`, `test_predict`, `test_examples`) had 152 passes and one failure:
`test_an_answer_is_fast[ask-0.5]`, with a median of 0.6684 seconds against the
unchanged 0.5 second limit. The map latency check passed. Shpetim's benchmark,
backend implementation and performance limits remain unchanged.

Final validation after restoring Shpetim's schema test: all 41 schema/map tests,
Ruff, formatting, frontend lint and the production build passed. The protected
upstream files were compared directly with `origin/main`, and the Task 57 UI
was compared with its previously tested merge; both comparisons matched exactly.
