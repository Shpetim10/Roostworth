# Task 65: the Accuracy page

1 January 2027. Branch `feature/accuracy-page`, based on `origin/main` at `5e497c2`, where Task 64 is complete. A separate worktree preserves the cancelled Task 46 draft and the existing stashes.

## What changed

The existing `/model` route now reads the locked `models/model_report.json` on the server and validates the consumed contract with Zod. The runtime read is inside a Suspense boundary using the installed Next.js `io()` API, so loading, missing, unreadable and malformed reports have explicit states. Missing or example data never supplies replacement metrics. The page requires no API endpoint and works offline.

- A full-width four-column comparison chart shows average absolute nightly-price percentage errors and their 95% intervals. Its axis includes the untuned model's error above 100%. The model selected before the test is marked by burgundy and an explicit “Roostworth / in use” label. A keyboard-accessible table contains the exact percentages, intervals and euro errors.
- The summary distinguishes the lowest measured point estimate from an established improvement. The paired price-gain interval crosses zero; the page does not claim statistical superiority. Gains use percentage points for price/bookings and EUR per year for income, with their source intervals.
- Coverage cards show prices, nights and income inside prediction ranges, alongside uncertainty intervals and the contract's 80% aim. Location results show actual test counts, price errors and intervals, with a warning on the smallest zone sample.
- Suspicious-calendar results come from the report's Task 54 tuning analysis, clearly separated from final-test scores. Zero flagged flats is a genuine zero, the two columns score the same flats, and the rule is not presented as proof that no nights were blocked.
- The ten anonymous failures are collapsible. Their reviewed observations and hypotheses are extracted from the unchanged `docs/failures.md` and paired only when references, locations, prices, bounds, gaps and directions match the report. Saved percentages are retained, including F02's 99.3%; they are not recalculated from cent-rounded prices. Missing or mismatched analysis is labelled unavailable without hiding the valid report.
- Existing report limitations, source date/version, training counts and the warning about future bookings remain visible. Technical terms use short explanations. Existing fonts, theme variables, shadcn/ui components, navigation and tabular numerical styling are reused.

## Files

Modified:

- `web/app/(app)/model/page.tsx`

Created:

- `web/components/app/accuracy-comparison.tsx`
- `web/components/app/accuracy-failures.tsx`
- `web/components/app/accuracy-report.tsx`
- `web/lib/model-report.ts`
- `web/lib/model-report.server.ts`
- `web/lib/model-report.test.ts`
- `web/e2e/accuracy.spec.ts`
- This note and twelve captures in `docs/screenshots/task-65/` (comparison and page, six viewport/theme combinations).

## Verification

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm test`: 306 passed in 18 files. New tests cover real-report/final-result consistency, every chart endpoint, signed gain interpretation, Task 64 pairing, legitimate zero values, and missing/malformed reports using temporary directories. Frozen files are never renamed or edited for tests.
- `npm run build`: passed, including the partially prerendered `/model` route.
- `npx playwright test e2e/accuracy.spec.ts --workers=1`: 30 passed across desktop 1280x900, tablet 768x1024 and mobile 375x812, each in light and dark mode. Tests compare rendered whisker coordinates with report endpoints, verify every table metric, keyboard controls, reviewed failure ordering and uncertainty wording, calendar caveats, limits, themes and document overflow.
- Visual review of actual Chromium captures complements the assertions. The first review found an overflowing tablet table and initially animated whiskers; local inline-size containment, adjusted metric grids and disabled error-bar animation fixed them. The final table scrolls within its container. Chart labels wrap on mobile. An earlier browser run also encountered Windows suspension/network timeouts; the complete successful rerun is the result reported above.
- `git diff --check` and the protected-file diff audit confirm that no backend, ML, model artifact, dataset, split, evaluation result, contract, Task 64 finding, map or Simulator implementation changes are included. No final evaluation, model training, Python model inference or data regeneration was run for this task.

## Local review and limitations

From `Roostworth-task65/web`, the development server runs on **http://127.0.0.1:3100/model**. A separate unchanged FastAPI service runs on port 8100 for the rest of the app; the Accuracy page itself reads local files and makes no API request. Existing services on ports 3000/8000 are left alone. Dependencies were installed from the existing lockfile without adding packages or changing the lockfile.

Try the chart/table switch, open the ten cases and expand F02/F06, then switch themes and resize to 375px. Source-file failures are covered by isolated loader tests; do not delete the locked report or rerun the final evaluation to preview an error. Exact addresses, nearby-comparable counts and independent source-row checks remain unavailable in the Task 64 analysis, and the page preserves that limitation.

The implementation was prepared for local review before publication.
