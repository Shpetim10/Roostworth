# Task 33: finance verification (27 December 2026)

Verification date: **27 December 2026**. Task 32 implementation: commit **`716c414`**.

The team independently completed the manual calculations, comparison with `web/lib/finance.ts`,
and tax verification. According to the supplied verification record, the actual `finance.ts` source
was retrieved from GitHub and executed independently using Node.js. All **35/35 checks passed**.
This note transcribes that completed verification; no calculations or tests were rerun for this
documentation update.

Amounts are in euros, occupancy and ROI are shares displayed as percentages, and payback is in
years. Each case uses the existing default yearly owner cost of EUR 300. The results below are the
team's verified expected results, including the supplied display rounding; intermediate values
retain the precision supplied by the team.

## Case 1 — required example

| Input | Value |
| --- | --- |
| Nightly rate | EUR 40 |
| Occupancy | 0.60 |
| Annual costs | EUR 2,500 |
| Purchase price | EUR 120,000 |
| Monthly rent | EUR 600 |

| Calculation / result | Verified expected value |
| --- | --- |
| Airbnb income: `40 × 0.60 × 365` | EUR 8,760.00 |
| Airbnb tax: `8760 × 0.15` | EUR 1,314.00 |
| Airbnb profit: `8760 - 1314 - 2500` | EUR 4,946.00 |
| Rent income: `600 × 12 × 0.95` | EUR 6,840.00 |
| Rent tax: `6840 × 0.15` | EUR 1,026.00 |
| Rent profit: `6840 - 1026 - 300` | EUR 5,514.00 |
| Break-even occupancy | 64.58% |
| Airbnb ROI | 4.12% |
| Rent ROI | 4.60% |
| Airbnb payback | 24.26 years |
| Rent payback | 21.76 years |

**Verification: 11/11 checks passed.**

## Case 2 — positive Airbnb profit

| Input | Value |
| --- | --- |
| Nightly rate | EUR 55 |
| Occupancy | 0.65 |
| Annual costs | EUR 3,200 |
| Purchase price | EUR 150,000 |
| Monthly rent | EUR 750 |

| Calculation / result | Verified expected value |
| --- | --- |
| Airbnb income: `55 × 0.65 × 365` | EUR 13,048.75 |
| Airbnb tax | EUR 1,957.3125 |
| Airbnb profit | EUR 7,891.4375 (EUR 7,891.44 displayed) |
| Rent income | EUR 8,550.00 |
| Rent tax | EUR 1,282.50 |
| Rent profit | EUR 6,967.50 |
| Break-even occupancy | 59.59% |
| Airbnb ROI | 5.26% |
| Rent ROI | 4.65% |
| Airbnb payback | 19.01 years |
| Rent payback | 21.53 years |

**Verification: 11/11 checks passed.**

## Case 3 — negative Airbnb profit

| Input | Value |
| --- | --- |
| Nightly rate | EUR 35 |
| Occupancy | 0.20 |
| Annual costs | EUR 3,000 |
| Purchase price | EUR 100,000 |
| Monthly rent | EUR 450 |

| Calculation / result | Verified expected value |
| --- | --- |
| Airbnb income | EUR 2,555.00 |
| Airbnb tax | EUR 383.25 |
| Airbnb profit | EUR -828.25 |
| Rent income | EUR 5,130.00 |
| Rent tax | EUR 769.50 |
| Rent profit | EUR 4,060.50 |
| Break-even occupancy | 65.02% |
| Airbnb ROI | -0.83% |
| Rent ROI | 4.06% |
| Airbnb payback | `null` |
| Rent payback | 24.63 years |

The negative Airbnb profit has no payback period; the expected result is `null`, not a negative
period or infinity.

**Verification: 11/11 checks passed.**

## Additional checks

| Check | Supplied inputs | Verified expected result |
| --- | --- | --- |
| Stress test | Case 1 with nightly rate -10%, occupancy -20%, annual costs +10% | Airbnb profit EUR 2,611.12 |
| Equivalent empty months | Rent increase from EUR 900 to EUR 1,050 | 1.714285714 months |

**Verification: 2/2 checks passed.**

## Verification outcome and tax scope

| Verification group | Result |
| --- | --- |
| Required example | 11/11 passed |
| Positive Airbnb profit | 11/11 passed |
| Negative Airbnb profit | 11/11 passed |
| Additional checks | 2/2 passed |
| Total | **35/35 passed** |

The team's independent results matched the Task 32 implementation, with monetary comparisons
matching to the cent. The tax verification and official source links are appended to
[`docs/decisions.md`](../decisions.md#task-33-rental-income-tax-verification--27-december-2026).
The verified 15% assumption covers private rental income classified as investment income under
Law No. 29/2023, as amended, including Law No. 125/2026. It does not universally cover registered
Airbnb or accommodation businesses. The 5% vacancy allowance and EUR 300 owner costs are project
assumptions, not legal tax rates or deductions.

This update preserves the earlier documentation as historical records, including Task 32's note
that verification was pending at the time it was written. No implementation files were changed
and Task 34 was not started. The user subsequently authorized a commit, integration into main,
and push of these documentation changes.
