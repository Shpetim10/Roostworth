# Task 20: learn from the other cities (27 December 2026)

`python tune.py` tries the settings (about 4 minutes) and writes `ml/best_params.json` and `price_other_cities` in `models/validation.json`. A second run gives the same files.

**In one sentence:** the model has learned how much dearer or cheaper than usual a flat is in its own city, mostly from its size, its cleaning fee and its equipment, and it has never seen a flat in Tirana.

## Result

Average error in percent of the real price, on cities the model has never seen. Every city counts the same.

| | Europe, all 361 cities | Europe, on the 6 similar cities | Similar cities only, on the same 6 |
| --- | --- | --- | --- |
| Always the typical price | 35.8 | 28.9 | 28.9 |
| Ridge | 28.3 | 22.3 | 24.2 |
| Random Forest | 27.5 | 21.5 | **23.2** |
| HistGradientBoosting | **27.2** | 21.6 | 23.5 |

68,183 flats in the European version, 1,376 in the similar one. Bold is the best model of each version, the one `train_price()` uses.

**These errors cannot be compared with the 25.3% of the baseline.** They assume that the typical price of the city is known, and they are about other cities. The comparison for Tirana is task 23.

## What we learned

- **More cities help.** In each of the six similar cities, HistGradientBoosting trained on Europe has a lower error than the best similar model. That is six cities only, and task 23 decides for Tirana.
- **The choice of model matters little.** HistGradientBoosting beats Random Forest by 0.3 points (95% interval 0.2 to 0.5, from drawing whole cities again) and Ridge by 1.2 (0.9 to 1.6). On the six similar cities, Random Forest is 0.2 points better. Always saying the typical price is 8.6 points worse.
- **Size does most of the work,** then the cleaning fee, the baths and a dishwasher. Mixing up the guests inside each city adds 3.6 points to the error, the cleaning fee 2.1, the distance to the centre only 0.2. So this step says little about location in Tirana. That has to come from task 23.

## Choices

- **Similar cities** are listed in `data/reference/similar_cities.json`, because city names do not belong in the code. Sarajevo is on the list but not in the data. Thessaloniki is called "Thessaloniki Municipal Unit" there.
- **Each model is tuned once per version.** 1,376 flats need simpler settings than 68,183.
- **The error is in percent of the real price,** the measure agreed in task 19. The target is still the logarithm.
- **Empty values become the median of the training flats.** The app sends the professional manager empty, which then counts as no manager.
- **Logarithm for minimum nights, cleaning fee and both distances,** because a few values are extreme (1,000 minimum nights). It matters for Ridge only.

## Good to know for later tasks

- `train_price()` returns the fitted model of both versions, and `predict_relative_rate()` a multiple of the typical price. Nothing is saved to `models/` yet, that is task 40.
- **The cleaning fee is in dollars** and says something about the price level of a city as well. The app takes it in euros, so it must be converted first. A user who types a higher fee will also get a higher predicted price. That is a pattern in the data, not a cause.
- The errors are slightly too good, because the settings were chosen on the same folds. With 361 cities this should hardly matter. With only six, in the similar version, it can matter more.
- A Random Forest adds up its trees in parallel, so two predictions can differ in the 16th digit. Compare them with a tolerance in task 40.
- Six cities in five folds means that one fold holds two of them.

## What failed on the way

- The best settings were at the edge of the search in some cases, so eight settings beyond it were tried once. Europe: at best 27.19 against 27.16. Similar: at best 23.37 against 23.24. The search was not changed.
- The first version of the test "same prediction twice" asked for exactly equal numbers and failed for the Random Forest, for the reason above. It now allows a difference of 0.000000000001.
