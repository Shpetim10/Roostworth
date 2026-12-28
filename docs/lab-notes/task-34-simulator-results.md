# Task 34: Simulator main results (27 December 2026)

Implemented on `feature/simulator-results`, created after pulling main at `211b2e6`.
Tasks 22, 32 and 33 are available. The existing Task 18 stash is untouched.

## Changes

- `web/app/(app)/simulate/page.tsx`: preserves the page heading, application shell and responsive
  form/results columns. Replaces the results placeholder with a client component inside Suspense.
- `web/components/app/simulator-results.tsx`: reuses `useFlat()`, `useMoney()`, `NumberCard` and
  the installed shadcn components. Shows exactly four main cards: nightly price, booked nights,
  yearly income and yearly profit. Uses Geist, tabular figures and semantic theme variables.
- `web/components/app/number-card.tsx`: adds an explicit empty value and supporting text, accessible
  named regions and card headings. Keeps loading skeletons distinct from missing costs. Card titles
  are 14px/600, figures 28px and range/helper text 12.5px, following the blueprint.
- `web/lib/prediction.ts`: typed request helper for the existing `/api/predict` proxy, with Zod
  validation of the frozen response fields consumed by this screen. It neither changes the API
  contract nor implements another prediction service.
- `web/lib/prediction.test.ts`: focused network/response validation tests using the existing
  `api/examples/predict.json` example.
- `web/e2e/simulator-results.spec.ts`: browser coverage for four cards, units, sources, unchanged API
  ranges, finance-engine profit, missing pin/costs, zero costs, losses, skeletons, retry, example and
  live response paths, area warnings, stale inputs, privacy, keyboard actions and responsive themes.
- `docs/screenshots/task-34/`: browser screenshots of the main results in desktop, tablet and mobile,
  in both light and dark themes.

## Data, privacy and calculation behaviour

The request body explicitly contains only `{ flat, pin }` from the shared state. Purchase price,
annual costs, owner costs and own rent remain in the browser. Requests do not include the current
page query or hash. No financial values are logged. Changing local money does not fetch again.

Property changes are coalesced for 250ms. Each result is tied to its public input and retry identity;
different inputs immediately show skeletons instead of the previous prediction. Effect cleanup
cancels pending timers and requests. A 15-second timeout produces the retry state. HTTP failures,
malformed used response fields and network errors never become displayed predictions.
This follows the Task 34 request to hide outdated results, overriding the blueprint's general
suggestion to retain and dim the last result while updating.

Price, nights and yearly income use the response's own low/likely/high values. Yearly profit uses
`profitFromIncome(prediction.income, money.yearlyCosts)` from Task 32, preserving the supplied income
band instead of multiplying rate and occupancy endpoints. All numbers go through `format.ts` and
round only for display. No formula or financial assumption was changed. Missing costs prompt for
input; explicit zero is valid and losses retain their minus sign and range.

The income card always carries the required survivor warning and excludes cleaning fees. The profit
card states the existing 15% tax assumption and its private rental investment-income scope from
Task 33. Response example status is explicit above the cards, including that calculated profit uses
example income. Area context shows nearby evidence, zone/city typical price error, uncertainty and
above-average-error warnings when applicable, plus model version and data date.

## Verification

- `npm run lint`: passed.
- `npm run typecheck`: passed.
- `npm test`: 115 passed across four files (108 existing and seven new network tests).
- `npm run build`: passed; all static routes, including `/simulate`, generated successfully.
- `npm run test:e2e`: 78 scenarios passed on the full run. The six failure/retry scenarios initially
  failed because an unscoped alert locator also matched Next.js's route announcer. After scoping
  the locator to the Simulator error region, `npm run test:e2e -- --last-failed` passed all six.
  All 84 scenarios have now passed across the full run and focused rerun, with no skipped tests.
- Browser coverage includes desktop 1280x900, tablet 768x1024 and phone 375x812, each in light and
  dark modes, plus the existing FlatForm regression suite. All six result screenshots were visually
  reviewed; no clipping or horizontal overflow was found. Generated Task 22 screenshots were
  restored so this change only adds Task 34 visual evidence.
- `git diff --check`: passed. Backend checks were not rerun because no Python/backend files changed.

The initial test fixture needed its generated `PredictAnswer` type so TypeScript selected the range
overload of `profitFromIncome`. Playwright uses the existing CommonJS setup, so its fixture reads
from the working directory rather than using `import.meta`. Both were corrected without changing
the contract, finance implementation or test configuration. On this Windows setup, use `npm.cmd`
if PowerShell blocks `npm.ps1`. The build retains the existing external package-lock warning.

## Local preview and limitations

From the repository root, run `python start.py` (or `.venv/Scripts/python.exe start.py`). Open
`http://127.0.0.1:3000/simulate`. With no pin, the page explains the missing location and links to
`/map` carrying the same flat. The current map still has no interactive pin placement; that remains
the map task. To preview results with a valid shared pin now, open:

`http://127.0.0.1:3000/simulate?lat=41.327&lng=19.819`

Enter yearly costs in the existing form (on mobile, open its summary button). The current backend
`/predict` is the Task 18 example endpoint, so this preview is labelled **Example data**. Live model
serving remains a later task; this implementation does not present the example as a live estimate.
If the Python service is stopped, the page shows the retry state. The frontend alone can be started
from `web/` with `npm.cmd run dev -- --hostname 127.0.0.1 --port 3000`.

The browser suite uses the existing official example response and controlled failure/uncertainty
variants, not trained model inference. Browser tests do not replace a manual screen-reader audit.
No comparison, stress UI, explanations, charts, AI summary or Decision Card was added. No models,
API schemas, financial formulas, homepage or unrelated page implementation changed. After verification,
the user authorized a commit and push of `feature/simulator-results`. No merge was requested.

## Follow-up: map link semantics (28 December 2026)

The missing-pin action rendered Next.js `Link` through Base UI `Button` without disabling native
button mode. Base UI's development-only check reported that the resulting anchor was not a native
button. The production browser suite had not exposed that development diagnostic.

On `fix/simulator-map-link`, the action now uses a native Next.js link with the installed
`buttonVariants` styling, matching the homepage's existing convention. Shared Button defaults and
the shadcn implementation are unchanged. The action keeps its appearance, focus styles and URL
with the shared flat, with native link keyboard/navigation behaviour.

The existing missing-pin regression test now checks that no `type="button"` attribute leaks onto
the link, Enter navigates to the map preserving the flat, no prediction request is sent and no native
button warning is emitted.

Follow-up verification passed: lint, TypeScript, all 115 Vitest tests and the production build.
The focused missing-pin Playwright test passed in all six existing viewport/theme projects.
The actual development server on port 3000 was also checked independently in light/dark modes
at 1280px and 375px: no Base UI native-button warning, and Enter navigation preserved the flat.
The existing external package-lock build warning is unchanged. No Python files changed, so backend
checks were not rerun. This verification initially left the fix local and uncommitted.

The user subsequently authorized publishing Tasks 34 and 35 together. The saved correction was
applied without applying the Task 18 stash, for a separate commit alongside Task 35. The combined
frontend checks and six viewport/theme missing-pin regressions are recorded in the Task 35 note.
