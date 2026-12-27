# Task 26: add honest ranges (27 December 2026)

`python -m ml.ranges` gives every prediction a low and a high value, measures how often they hold on the tuning half, and writes `ranges` in `models/validation.json` (about 40 seconds). A second run gives the same file.

**In one sentence:** about 8 of 10 real values fall inside the ranges, but the price range is too narrow at the edge of the city, and the range for nights is so wide that it mostly says "we do not know".

## How it works, to explain aloud

1. Two models learn from the other cities, one the 10th and one the 90th percentile. For each flat they say how far low and high lie from the first prediction of step 1.
2. We put these two distances around the likely value of the version we use.
3. On the tuning half we look at how far each real value lies outside its range, or how far inside. Each likely value comes from folds that did not see the flat.
4. We take the one number that brings 80% of the flats inside, and add it to both distances of every flat. It is `widen_by`. Below zero it makes the ranges narrower.
5. A distance never goes below zero, so low, likely and high are always in order. Nights are kept between 0 and 1.

## Result on the tuning half

123 flats, five folds of whole H3 cells. The intervals come from drawing the 10 cells again 1,000 times (seed 42).

| | Inside, in percent | Before widening | Typical width when measured | `widen_by` in the app |
| --- | --- | --- | --- | --- |
| **Price, other cities with tuning** | **82.1 (59.6 to 89.6)** | 83.7 | 37 euros | -0.025 |
| Nights, baseline | 89.4 (78.9 to 96.0) | 67.5 | 72 points | 0.054 |
| Nights, only the level of Tirana | 83.7 (69.9 to 92.6) | 73.2 | 61 points | 0.028 |
| Nights, other cities with tuning | 78.9 (63.9 to 88.0) | 71.5 | 61 points | 0.039 |

For price, `widen_by` is a logarithm: -0.025 brings each end about 2.5% closer. For nights it is a share of the year.

| Inside, in percent | Flats | Price | Nights, baseline | Nights, level | Nights, tuning |
| --- | --- | --- | --- | --- | --- |
| Centre | 77 | 87.0 | 88.3 | 80.5 | 80.5 |
| Middle | 32 | 81.2 | 93.8 | 87.5 | 75.0 |
| Edge | 14 | **57.1** | 85.7 | 92.9 | 78.6 |

**Pass mark 3 of task 19 (70% to 90%)** is met by all four on the tuning half. The baseline for nights is only just below 90%, see the next part.

## The 89% of the baseline is too flattering

One cell holds 55 of the 123 flats. When we hold it back, only 68 flats are left to learn from. The baseline then makes larger errors, so its ranges are widened by 0.148 instead of the 0.054 of the app. These wide ranges are then tested on the 55 flats of that cell.

A second way to measure keeps the held-back predictions of all 123 flats and learns only `widen_by` without the fold. It is less strict, because the other predictions have seen the fold, but its widening is closer to that of the app. Both are saved, the second as `less_strict_coverage_percent`:

| Inside, in percent | Strict | Second way | Typical width in the app |
| --- | --- | --- | --- |
| Price | 82.1 | 82.9 (61.4 to 90.0) | 33 euros |
| Nights, baseline | 89.4 | 80.5 (67.1 to 91.8) | 64 points |
| Nights, level | 83.7 | 82.1 (67.1 to 91.9) | 60 points |
| Nights, tuning | 78.9 | 80.5 (65.2 to 89.6) | 62 points |

So do not read the 89.4 as "the baseline has the safest ranges". All four are close to 80%.

## What we learned

- **The edge is a weak spot for price.** 6 of 14 real prices are outside, 3 above and 3 below. With 14 flats this is rough, but the app should not sound sure there.
- **Cheap and dear flats fall outside more often.** Under 35 euros 56% are inside (18 flats), from 35 to 75 euros 93% (86 flats), above 75 euros 58% (19 flats). Task 23 found the same: cheap flats are predicted too high, dear ones too low. The 80% holds for all flats together, not for every kind of flat.
- **Price ranges fit almost without a change.** Prices in Tirana are about as spread out around the prediction as in the other cities. Nights are a little more spread out.
- **The range for nights is honest and nearly useless.** A typical flat gets about 4% to 67% of the year if only the level is corrected, and 0% to 74% with the baseline. All inputs together say little about it, see task 25.
- **The percentile models add little here.** One fixed distance for every flat gives about the same width and share inside (price 80.5%, with ranges about 4% narrower). We keep them, because the plan asks for them and they are wider for unusual flats. Worked out once for this note, after seeing the result.

## Choices

- **Nights have three versions,** because task 39 still has to choose between them. Price has only the tuned one, which met pass marks 1 and 2.
- **The percentiles for nights learn with a price ratio of 1,** unlike the likely value. We never know whether an owner will ask more or less than usual, so the range has to cover that too. With real ratios the result is nearly the same.
- **No new settings.** The percentile models use the settings of step 1 for all of Europe.
- **Whole fold held back.** Taking `widen_by` from all 123 flats and testing on the same flats would give 80% by construction.
- **For the strict measure, the options of a version are chosen once per fold,** not again for every error behind `widen_by`. Too few cells would be left. The `widen_by` of the app does choose again for every fold.
- **`ml/tirana.py` had to change:** `held_back_level()` now uses a new function, `predict_level()`, so that this version can also predict new flats. `python -m ml.tirana` still gives exactly the same files.

## Checks

- Tests: low, likely and high are in order for 500 made-up flats, also when the ranges are made much narrower or wider. No flat has a say in its own range.
- The same on the real models, once by hand, with 500 flats mixed from the inputs of the tuning half. All in order, nights between 0 and 1.
- The test half was not opened.

## Good to know for later tasks

- **For the app (tasks 40 and 41):** `train_percentiles()`, then `distances()`, then `rate_range()` or `nights_range()` with the saved `widen_by`. The flats need the columns of `add_step_1()` and `add_step_1_nights()`. Rates are in dollars.
- **For the income (task 27):** `held_back()` with `settle_again()` gives the likely value of each flat in any version, from folds that did not see it. Do not multiply the two lows.
- **Run `python -m ml.ranges` after `python -m ml.tirana`** if anything in step 1 or 2 changes. Otherwise `widen_by` no longer fits.
