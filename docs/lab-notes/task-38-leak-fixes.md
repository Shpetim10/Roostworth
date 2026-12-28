# Task 38: fix the leaks (29 December 2026)

Findings 1, 2 and 3 of `docs/leak-report.md` are fixed, 4 to 6 are accepted. The baseline was not changed.

## Scores before and after

**No score changed.** We ran baseline, price, nights, ranges and income again. Every number that was in `models/validation.json` is the same, and so are the settings in `ml/best_params.json`. New is only the second comparison:

| Error in percent | As built, before and after | Times one number, new |
| --- | --- | --- |
| Baseline | 25.3 (21.6 to 32.6) | 22.7 (19.6 to 28.9) |
| Tirana only | 24.1 (20.3 to 33.4) | 24.3 (21.1 to 31.3) |
| Other cities with tuning | 21.2 (18.9 to 27.6) | 19.9 (18.1 to 25.8) |
| **Gain of tuning over the baseline** | **4.1 (1.2 to 7.6)** | **2.8 (-0.4 to 6.0)** |

## What changed

- **Finding 1.** `ml/tirana.py` saves `times_one_number` beside the scores. Number and options are chosen without the fold of the flat. `settle_tuned()` moved there from `ml/ranges.py` and is now called `settle_options()`, because Tirana only uses it too.
- **Finding 2.** Only words, in `docs/decisions.md`. There is no page yet that claims the model is better.
- **Finding 3.** `write_check()` in `ml/contract.py` leaves out the test cells. `downloads/check_20.csv` was drawn again: 0 of 20 are test flats. The old file had no answers in it. The path of the test cells and the H3 resolution moved to `ml/contract.py`, because `ml/split.py` and `ml/features.py` already import from there.

The five new tests failed before the fixes. The made-up data in `tests/test_contract.py` now also has a list of test cells, empty by default. No existing check was changed.

## Good to know for later tasks

- **Task 10:** use the new `check_20.csv`. Forget a copy of the old one.
- **Task 39:** pass mark 2 is met as written. In the second comparison the interval includes zero. Say both.
- **Task 65:** the wording is in `docs/decisions.md`.
