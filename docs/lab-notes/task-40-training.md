# Task 40: one command that trains everything (29 December 2026)

`python train.py` rebuilds the models of the app and saves them in `models/` (about 40 seconds, 2.6 MB in total). It changes no score and no setting.

**In one sentence:** the saved files hold the models we measured, and no row of a single flat.

## What is saved

| File | Content |
| --- | --- |
| `model.joblib` | Step 1 for the price, the correction with its option, the medians of the baseline, the averages where the reasons start, the middle distance of the Tirana flats to the centre |
| `nights.joblib` | Step 1 for nights and the level of Tirana, 32.2% of the nights |
| `ranges.joblib` | The 10th and 90th percentile models, the two widening numbers (-0.0252 for the price, 0.0275 for nights), 123 pairs of errors |
| `manifest.json` | Data date, sources with their rows, commit of the code, scikit-learn version, SHA-256 of the three files |

The classes are in `ml/trained.py`. `predict_ranges()` there gives low, likely and high for rate, nights and income.

## What we decided on the way

- **The data date is 30 November 2026,** the last day of the latest source in `data/sources.json`. The Kaggle source, with nearly all flats, ends in January 2026. The manifest shows the last month of each source.
- **It stops instead of saving something we did not measure.** If the widening numbers differ from `models/validation.json` by more than rounding, or if a source was not loaded again, nothing is saved.
- **It can only save the nights version of task 39.** Any other value of `NIGHTS_VERSION` stops it.
- **`ml/reasons.py` now starts from saved averages** instead of the tuning half. For all 123 tuning flats base, steps and labels are the same as before, apart from rounding in the 14th decimal. In its tests only the calls changed, not what they check.

## Checks

- Three runs on the real data gave exactly the same files, byte for byte.
- The saved baseline gives the same rate and nights as the old function for all 123 tuning flats.
- Tests on made-up tables: two runs, a new process that has only the saved files, a test half with absurd prices that changes nothing, missing Tirana settings, and ranges that were not measured.
- The test half was not opened.

## Good to know for later tasks

- **Task 41:** load the three files, compare their SHA-256 and the scikit-learn version with the manifest, then call `predict_ranges()`. Everything is in dollars. `explain_rate()` returns euros. For `upgrades()`, `predict_nights` must add the first prediction itself: `lambda flats: nights.predict(price.add_step_1(flats))`.
- **Tasks 41 and 42:** the input `distance_relative` is `distance_km` divided by `typical_km` of the price model, the middle distance of all Tirana flats (0.85 km). Task 40 does not name this number. We added it, because `/predict` would otherwise need `features.parquet`, which is not in Git. It is worked back from the tuning flats, so the test half stays closed. A flat also needs `distance_zone` and `zone_rent_level`.
- **The medians for rare sizes come from very few flats.** The tuning half has two studios and two flats with four bedrooms, so their saved median is the middle of two real prices.
- **Task 53** adds the groups to `train.py`.
