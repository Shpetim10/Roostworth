# Task 15: build the simple baseline (26 December 2026)

`python -m ml.baseline` scores the baseline and writes it to `models/validation.json`. A second run gives the same file.

**In one sentence:** the baseline is the median price, and the median share of nights, of flats with the same number of bedrooms in the same distance zone.

With fewer than five such flats, the same bedrooms in the whole city count. If there are none, the closest number of bedrooms counts.

## Result on the tuning half

123 flats, five folds of whole H3 cells. The intervals come from drawing the 10 cells again 1,000 times (seed 42).

| | Average error | 95% interval | Median error |
| --- | --- | --- | --- |
| Rate, euros | 17.03 | 11.3 to 30.0 | 8.79 |
| Rate, percent | 25.3 | 21.6 to 32.6 | 19.5 |
| Nights, percentage points | 20.5 | 15.6 to 23.6 | 19.7 |

| Average error | Flats | Rate, euros | Rate, percent | Nights, points |
| --- | --- | --- | --- | --- |
| Centre | 77 | 13.89 | 24.2 | 22.8 |
| Middle | 32 | 24.50 | 27.3 | 17.0 |
| Edge | 14 | 17.21 | 27.4 | 15.2 |

Only the average errors of all flats are saved. The intervals, medians and zones were worked out once for this note. Task 23 saves them for all four versions.

## What we learned

- **Two flats make up a quarter of the euro error.** They really cost 357 and 329 euros, and the baseline misses them by 291 and 216. Without them the average error is 13.12 euros instead of 17.03. The percentage is steadier, so task 19 should not rest on euros alone.
- **Bedrooms do the work, distance zones do not.** One median for the whole city is off by 21.22 euros and 29.2%. The same bedrooms without zones give 17.04 euros and 24.8%, as good as with zones. We keep the zones, because the plan fixes the baseline and changing it after seeing the score would not be fair.
- **For nights the baseline knows nothing.** One median for the whole city is off by 20.5 points as well. Task 25 expects this target to be hard.
- **Most flats use the first rule:** 98 of 123 have five similar flats in their zone. 21 use the same bedrooms in the whole city, for 7 of them from fewer than five flats. 2 use the closest number of bedrooms and 2 have unknown bedrooms.

## Good to know for later tasks

- **Use `cell_folds()` for every model on the tuning half,** so that all versions are compared on the same folds. The folds have 55, 23, 16, 15 and 14 flats. The largest is one cell and cannot be made smaller.
- `held_back_baseline()` gives the prediction of each flat, `mean_errors()` the three errors, and `save_scores()` adds a result to `models/validation.json` without touching the others.
- The baseline for 3 and 4 bedrooms comes from 5 and 2 flats. Its 262 euros and 64% of nights for 4 bedrooms mean very little.
- The factor for older Tirana prices was measured on the whole tuning half, so also on the flat being predicted. It is one number for all flats and hardly matters here.

## Notebooks

- `01_data_check` and `02_features` are filled in completely, because everything they show now exists. In `notebook.ipynb` only "Data" and the baseline in "Four versions compared" are filled. The rest follows with the models and in task 80.
- They show totals and averages only: no ids, and no price or nights of the test half. The results are saved in the files, because the tables they read are not in Git.
- `01` compares our price with the market on the tuning half only. The full comparison was made before the split and is in `docs/units.md`.

## What failed on the way

The notebooks did not start at first. On this laptop the Jupyter kernel `python3` in `~/Library/Jupyter/kernels/` points to a deleted folder of another project. It was not changed. With `JUPYTER_PREFER_ENV_PATH=1` Jupyter uses the kernel of our own environment.
