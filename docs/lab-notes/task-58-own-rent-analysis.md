# Task 58 — “I know my price”

29 December 2026. Branch: `feature/own-rent-analysis`, created from fetched
`origin/main` at `161b570`. The initial working tree was clean. Tasks 57, 56 and
43 were verified in source and their existing lab notes; Task 39's decision in
`docs/decisions.md` explicitly retains Tasks 57 and 58. Existing stashes remain
untouched. No commit, push or merge is requested before review.

## Implementation

- Added **I know my price** beside **Estimate it for me**, keeping the existing
  shared monthly-rent input and rental comparison layout. It opens an accessible
  region with the entered price, reference estimate/range and comparison result.
- Both options share the existing request, optional size/features, response,
  abort handling and invalidation lifecycle. Opening the new option requests the
  current reference only if one is not already available/loading. Money changes
  do not refetch predictions or rental references. Editing public inputs hides
  stale results immediately and requires a fresh reference.
- `useFlat()` supplies the location/type and `useMoney()` supplies the entered
  rent. Private rent and provenance retain the existing browser storage and
  navigation behavior. They are never added to API requests or query strings.
- `ownRentAnalysis()` in `finance.ts` composes the existing `compareOwnRent()` and
  `emptyMonths()` functions. No existing formula, setting or classification rule
  changed. The only new amount is the potential yearly asking-rent gap for a
  below-estimate price, calculated centrally in the finance module.
- Exact 90%/110% boundaries and the high endpoint are inclusive; exceeding the
  reference high takes precedence, including narrow ranges. A higher price adds
  the empty-month threshold even when still inside the 10% band.
- “Ordinary” elsewhere means the existing `within_estimate` result for another
  returned cluster: within 10% and inside its range. `ordinaryRentAreas()` only
  filters/deduplicates actual `other_clusters[].zones`; it has no invented area
  list, rental coefficients or frontend copy of the backend estimate formula.
  When none match, it explicitly says no returned area is in line at that price.
- Entered rent, including zero, takes priority. **Use this rent** is disabled
  until the entered amount is cleared; a second guard prevents overwriting it.
  Reference-applied amounts are not relabelled as user input. Editing them turns
  them into entered rent using the existing provenance mechanism.
- An optional validity callback on `FlatNumberField` lets this panel suppress
  conclusions for an invalid draft without changing existing validation or
  replacing the last valid stored amount. The financial comparison explicitly
  explains that it retains that last valid amount while the draft is corrected.
- Missing, zero/invalid reference estimates, unsupported apartment types, loading,
  errors and stale inputs have explanatory states. Example responses retain an
  **Example data** badge and explicitly identify their values/areas as examples.
- Uses existing NumberCard, SourceLabel, Button, semantic theme colours,
  typography, spacing and tabular numbers. No dependencies or global styles added.

## Interpretation and limitations

The yearly difference is `(reference likely − entered rent) × 12`, before tax,
costs and empty periods. It is explicitly described as an asking-rent gap assuming
twelve occupied months, not a profit forecast or a promised gain. The existing
Airbnb/tenant financial comparison continues to use the unchanged tax, vacancy
and owner-cost assumptions. No financial verification or tax rule was changed.

Only the current API reference and its other clusters support area conclusions.
No estimate means no pricing verdict; no matching cluster means no invented area.
Reference values are asking rents, not signed contracts or ML predictions.
After reload/navigation, rent persists but the reference is retrieved again when
the option is opened; stale estimates are not persisted as facts.

## Verification

- Required example: €1,050 against €900 with range €720–€1,080 is
  **High, but possible.** `emptyMonths()` returns 1.7142857142857142, displayed as
  **1.7 more empty months a year**.
- `npm run lint`, `npm run typecheck`, `npm test`: passed; 231 unit tests across
  11 files, including 19 new own-rent checks.
- `npm run build`: passed. Only the existing warning about the unrelated
  `C:\Users\sara\package-lock.json` remains.
- Browser regressions: **108/108 passed** in 6.6 minutes with
  `npx playwright test e2e/own-rent.spec.ts e2e/rent-estimate.spec.ts
  e2e/rental-comparison.spec.ts --workers=2`, covering desktop, 375px mobile and
  tablet in both themes. Includes 36 new Task 58 scenarios and 72 existing Task
  57/43 regressions. No tests skipped. The existing Task 57 apply test now asserts
  that an entered rent disables apply, then explicitly clears it before applying.
- Four additional actual-service Chrome reviews passed at desktop/mobile and
  light/dark, with `example=false` and no JavaScript page errors or external
  network dependencies. The real cluster-B reference was €820.80, with range
  €656.64–€984.96. A deliberately entered test price of €1,000 produced
  **Likely overpriced here.**, the 2.2-month threshold, and only the matching
  cluster's returned zone names. The reference was not replaced with the worked
  example's €900. Opening/closing/reopening reused the current response; requests
  contained exactly `type`, `m2`, `pin` and `features`, without private money.
- The first live attempt timed out before the rental section became available
  during a delayed local browser run. Both APIs subsequently returned HTTP 200;
  repeating all four live contexts completed successfully without code changes.
- Automated own-rent scenarios deliberately use the existing labelled API example
  fixture (with explicit test values for the required example), never production
  substitutes for real references.

Review captures: [desktop light, real reference](../screenshots/task-58/live-desktop-light.png),
[mobile dark, real reference](../screenshots/task-58/live-mobile-dark.png), and
[the required worked example at 375px](../screenshots/task-58/mobile-light.png).

## Files

- New: `web/components/app/own-rent-analysis.tsx`, `web/lib/own-rent.ts`,
  `web/lib/own-rent.test.ts`, `web/e2e/own-rent.spec.ts`, this note, and review
  captures under `docs/screenshots/task-58/`.
- Modified: `web/components/app/rent-estimate.tsx`,
  `web/components/app/rental-comparison.tsx`,
  `web/components/app/flat-number-field.tsx`, `web/lib/finance.ts` (additive helper
  only), and `web/e2e/rent-estimate.spec.ts` (clear entered rent before applying
  the reference, with an explicit priority assertion).

## Manual review

Run `.venv/Scripts/python.exe start.py` from the repository root. Open `/simulate`,
choose a supported location and enter a monthly rent in the rental section. Open
**I know my price**. Check each verdict and the returned reference range. Open
**Estimate it for me** to adjust size/features, then get a fresh estimate. Verify
that entered rent is retained; clear it before using **Use this rent**. Try zero,
blank and invalid drafts, navigate away/Back, and reload. Repeat at 375px and in
both themes. The €1,050/€900 example is an automated worked example; a live location
can have a different reference and therefore a different classification.

API/ML implementations, contracts, reference datasets, map improvements,
prediction coverage, H3 data, coordinate validation and Tasks 40–42 are unchanged.

## Approved integration follow-up

The user subsequently approved commit, push and merge. The Task 58 implementation
was committed as `6f35630` using the user's existing Git identity. Fetched main
`d978204`, including Shpetimi's Task 44, merged without conflicts; his added similar-
response route in the rental estimate test setup was preserved. Task 59 is on a
separate feature branch and integrates this Task 58 commit. Combined frontend
lint, TypeScript, production build and 260 unit tests passed before the final
browser regression run. No existing financial formula or backend implementation
was changed by Task 58.

Final integrated verification: 260 unit tests and all 396 distinct browser cases
have successful coverage across the full attempt and focused reruns; 399 Python
tests, lint, TypeScript, production build and Ruff checks passed. The exact run
breakdown, protected-path audit and local-data limitation are recorded in the
[Task 59 integration note](task-59-map-rental-comparison.md).
