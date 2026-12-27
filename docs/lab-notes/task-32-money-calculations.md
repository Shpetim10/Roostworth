# Task 32: money calculations (27 December 2026)

Implemented on `feature/money-calculations`, created from updated main `9e2fcf3`. Task 21's shared
schema, hooks and money types are present. Tasks 22 and 56 and Shpetim's other implementations are
unchanged. The previous Task 18 stash is untouched. After verification, the user authorized a commit
and integration into local main. No push was requested.

## Files and functions

Modified `web/lib/finance.ts` and `web/lib/finance.test.ts`. Added
`web/scripts/finance-example.mjs` and this note. The worked-example JSON, API contract, UI, shared
state, dependencies and model code are unchanged.

The engine exports small pure functions, without browser access, requests, logging or rounding:

| Function | Inputs / result |
| --- | --- |
| `airbnbIncome(rate, nightsShare)` | Yearly gross income in euros |
| `incomeTax(income)` | Assumed income tax in euros |
| `profitFromIncome(income, yearlyCosts)` | After-tax profit; preserves existing model income bounds |
| `airbnbProfit(rate, nightsShare, yearlyCosts)` | Convenience calculation from price and occupancy |
| `rentIncome(monthlyRent)` | Yearly income after the vacancy allowance, before tax |
| `rentProfit(monthlyRent, ownerCosts?)` | Yearly after-tax tenant profit, owner costs default to 300 |
| `breakEvenNights(tenantProfit, yearlyCosts, rate)` | Occupancy share needed to equal tenant profit |
| `returnOnInvestment(profit, purchasePrice)` | Annual return as a share, including losses |
| `paybackYears(purchasePrice, profit)` | Years to recover the price, or null |
| `emptyMonths(increase)` | Additional empty months cancelling a proportional rent increase |
| `compareOwnRent(ownRent, reference)` | Category from the typed monthly rent and reference range |
| `stress(input, changes)` | Stressed inputs, incomes, profits, difference, break-even, ROI and payback |

`FINANCE_SETTINGS` is the one frozen settings object: 15% tax, 5% vacancy (`emptyWeeks`, matching
the fixture's existing name), default EUR 300 yearly owner costs, 365 days, 12 months and 10% rent
tolerance. These are the project's assumptions from Task 32 and Appendix B, not a verified tax rule.
Task 33's human calculation and tax-source review remain pending; no completion marker was changed.

## Inputs, invalid values and ranges

- Types come from the generated Range/ProfitRange contract and Task 21's Money type. No hand-written
  replacement API schema, `any`, or runtime package was introduced. Scalars return `number | null`;
  passing a range returns bounds with the same low/likely/high names.
- Invalid, missing, nonfinite, negative income/rate/cost or malformed range inputs return null.
  Occupancy inputs must already be between 0 and 1. A zero rate or occupancy gives zero income;
  costs can still make profit negative. A missing yearly cost is unknown, not silently zero.
- A missing/null owner cost uses the specified EUR 300 default; explicit zero is respected.
  ROI and payback require a finite positive purchase price. Negative and zero profit are meaningful
  for ROI, but give no payback. Overflow and zero denominators never escape as NaN or Infinity.
- Break-even above 1 is retained: the existing contract explicitly calls it "never". A negative
  algebraic break-even is returned as null rather than presenting negative occupancy. Zero is valid.
- Range calculations evaluate endpoint combinations so costs and denominators have the correct
  direction, including negative ROI. They are conservative arithmetic bounds, not calibrated
  confidence intervals. When a model already supplies an income range, use `profitFromIncome`
  rather than reconstructing that range by multiplying rate and occupancy bounds.
- Payback reverses profit bounds. A profit band crossing zero can produce, for example,
  `{ low: 2.5, likely: 5, high: null }`; the high payback is undefined, rather than negative or infinite.
  All-undefined payback bounds return null. Invalid input ranges are refused as a whole.
- Stress changes are proportional: -0.2 nights means multiply occupancy by 0.8, not subtract 20
  percentage points. Reductions below -100% and nonfinite changes are invalid. Increased occupancy
  is capped at 1; a complete reduction reaches 0. Airbnb yearly costs change, while tenant owner
  costs remain fixed, matching Appendix B. Omitted monthly rent/purchase price leaves dependent
  results null. No unentered amount is invented. Inputs and ranges are not mutated.

## Rent comparison boundaries

For normal backend ranges (15% or 20% around likely):

| Category | Boundary |
| --- | --- |
| `below_estimate` | Own rent strictly below 90% of likely |
| `within_estimate` | 90% through 110%, inclusive |
| `high_but_possible` | Above 110%, through reference high, inclusive |
| `above_range` | Strictly above reference high |

Tasks 32/58 do not define precedence when an unusual reference range is narrower than 10%. The
engine explicitly gives `above_range` precedence whenever the entered price exceeds high. This
does not overlap categories for the existing rent backend. This interpretation is documented and
tested, rather than presented as an additional approved market assumption.

The Task 58 example, EUR 1,050 against likely EUR 900 and high EUR 1,080, is `high_but_possible`.
The proportional increase is `1050 / 900 - 1`, giving 1.7142857142857142 equivalent empty months.
No rent API integration or overpricing interface was added.

## Required printed example

Run from `web/` with the project's Node version:

```powershell
node --experimental-strip-types scripts/finance-example.mjs
```

The script only prints the fixed Task 32 example, never user browser state. It uses the engine for
all money calculations and the existing `euro`/`percent` helpers for display. Full precision is kept
until display. Node may emit a harmless typeless-package warning when directly loading TypeScript;
the repository's module configuration was not changed to suppress it.

1. Airbnb income: `40 x 0.60 x 365 = EUR 8,760.00`.
2. Assumed Airbnb tax: `8760 x 0.15 = EUR 1,314.00`.
3. Airbnb profit: `8760 x 0.85 - 2500 = EUR 4,946.00`.
4. Tenant income after vacancy: `600 x 12 x 0.95 = EUR 6,840.00`.
5. Assumed tenant tax: `6840 x 0.15 = EUR 1,026.00`.
6. Tenant profit: `6840 x 0.85 - 300 = EUR 5,514.00`.
7. Break-even: `(5514 + 2500) / (0.85 x 40 x 365) = 8014 / 12410`, or **64.5770%**.
8. Airbnb ROI: `4946 / 120000`, or **4.1217% per year**.
9. Tenant ROI: `5514 / 120000`, or **4.5950% per year**.
10. Airbnb payback: `120000 / 4946`, or **24.2620 years**.
11. Tenant payback: `120000 / 5514`, or **21.7628 years**.

## Verification

- `npm test`: **108 passed** across all three test files; 63 finance tests replace the five previous
  TODOs. Every row of `finance.cases.json` is tested with its original expected value, to the cent
  for money and payback, and to the fixture's four decimal places for shares/months.
- Tests include the required example, unrounded results, zero/loss/missing-price cases, owner-cost
  defaults, all rent category boundaries, Task 58's example, denominator failures, overflow, range
  order and inversion, calibrated income ranges, stress clipping and nonmutation.
- `npm run lint` and `npm run typecheck`: passed.
- `npm run build`: passed, including TypeScript and all static pages. Next.js emits the existing
  warning about an external `C:/Users/sara/package-lock.json`; the build completes successfully.
- The printed example command exited successfully. No frontend design, generated schema, backend,
  or package files changed. Browser tests were not rerun because this task adds no UI or integration.
