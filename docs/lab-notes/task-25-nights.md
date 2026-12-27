# Task 25: build the nights model (27 December 2026)

`python tune.py` now tunes price and nights (about 9 minutes, a second run gives the same results) and writes `nights` in `ml/best_params.json` and `nights_other_cities` in `models/validation.json`. `python -m ml.tirana` then compares the versions for both (about 30 seconds) and writes `nights_tirana` in both files. The price results did not change.

**In one sentence:** the other cities know a little about which flats are booked more than usual, but in Tirana no version beats the baseline by more than luck could explain.

## The chain, to explain aloud

1. The price model says how dear a flat like this usually is in its city, such as 1.2 times the typical price.
2. The nights model gets the same inputs as the price model, and this predicted price.
3. In training it also gets the ratio of the real price to the predicted price. So it learns what happens when an owner asks more than usual for such a flat.
4. A new flat has no real price yet. So we say the ratio is 1: the owner asks the usual price.
5. The nights model answers "3 points more than a typical flat". Step 2 adds the level of Tirana.

The predicted price always comes from a model that has never seen the city of the flat. If it had, its errors would be too small, and the nights model would trust it too much.

## Step 1, on cities the model has never seen

Average error in percentage points of a year, ratio 1. Every city counts the same.

| | Europe, all 361 cities | Europe, on the 6 similar cities | Similar cities only, on the same 6 |
| --- | --- | --- | --- |
| Always the typical share | 16.70 | 19.22 | 19.22 |
| Ridge | 16.08 | 18.61 | **18.57** |
| Random Forest | 15.95 | 18.39 | 18.61 |
| HistGradientBoosting | **15.78** | 18.29 | 18.58 |
| Best model with real ratios | 15.27 | | 18.08 |

The model is better than the typical share in 89% of the 361 cities, but only by 0.92 points (95% interval 0.84 to 0.99, from drawing whole cities again). For price the same step gained 8.6 points out of 35.8.

## Result on the tuning half

123 flats, five folds of whole H3 cells, ratio 1. The intervals come from drawing the 10 cells again 1,000 times (seed 42).

| | Error in points | With real ratios, only as a warning |
| --- | --- | --- |
| A Baseline | 20.5 (15.6 to 23.6) | |
| B Tirana only | 23.6 (17.7 to 26.2) | |
| **C Other cities without tuning, Europe** | **18.6 (15.8 to 20.8)** | 18.7 (14.7 to 19.9) |
| C Other cities without tuning, similar cities | 19.4 (16.5 to 21.1) | 19.2 (15.0 to 20.6) |
| D Other cities with tuning | 19.6 (16.3 to 23.2) | 19.5 (14.8 to 21.8) |
| *Added later:* E Step 1 plus only the level of Tirana | 18.9 (15.9 to 21.6) | 19.1 (14.6 to 20.8) |

**E is not one of the planned versions.** We added it after seeing the other results, because the slopes of D did harm. It has nothing to choose: step 1 of all of Europe, which already did better in the other cities, plus one number, the average of what step 1 leaves over in the other folds.

| Gain over the baseline | Points |
| --- | --- |
| D Other cities with tuning | 0.9 (-1.7 to 1.7) |
| C Other cities without tuning, Europe (worked out once for this note, not saved) | 1.9 (-0.3 to 3.4) |
| E Only the level | 1.5 (-0.7 to 2.8) |

| Error in points | Flats | A | B | C, Europe | D |
| --- | --- | --- | --- | --- | --- |
| Centre | 77 | 22.8 | 25.1 | 20.3 | 21.1 |
| Middle | 32 | 17.0 | 20.1 | 15.2 | 17.0 |
| Edge | 14 | 15.2 | 23.5 | 16.8 | 16.9 |

**Pass marks of task 19, for nights:** mark 1 is met, D has a lower error than A and B. **Mark 2 is missed,** the interval of the gain over A includes zero. Mark 3 needs the ranges of task 26.

## What to ship

**For now the baseline, with a wide range.** That is what the task says if nothing beats it, and task 39 decides.

E is the main alternative, and you should look at it in task 39:

- For it: a lower error than A, B and D, and on average it still beats A by 1.0 points or more without any one of the 10 cells. Tirana's level comes from the tuning half, as our rule asks. Amenities change the nights.
- Against it: its interval includes zero, so it misses mark 2 as well, and it was added after seeing the results. It is closer than A for only 55% of the flats.
- It sorts flats in the right order. In the third with the lowest prediction, flats were really booked 27% of the year on average, in the middle third 33%, in the highest 44%. The predictions were 29%, 35% and 40%.
- For yearly income, the tuned price times E is off by 4,233 euros on average, the tuned price times the baseline nights by 4,562, and the baseline for both by 4,433. The gain over the baseline for both is 201 euros (-195 to 526), so this can be luck too. Worked out once for this note. Task 27 does it properly.

C has the lowest error of all, but two things speak against it:

- Its interval just includes zero. We would pick it after seeing the result. And its level is the typical share of the other cities, 31.8%, although our rule says that Tirana's level comes from the tuning half. That the two are so close (32.2% from the tuning half) is luck we could not have counted on.

## What we learned

- **Slopes hurt.** D may correct two slopes, and with 10 cells it finds a pattern that is not there. In the fold of 16 flats it chose distance and rent level, and its error was 26.8 points where C had 22.4.
- **B is the worst.** Its choice of settings changes from fold to fold. On the cells that chose the settings it looked like 20.1 points, on new cells it is 23.6.
- **Real ratios hardly flatter us.** The plan expected a big effect. In the other cities it is 0.5 points, in Tirana 0.1 for D and none for C. We still score with ratio 1.
- **Dearer than usual means fewer nights** in the other cities: at 1.3 times the usual price about 4 points fewer, at 0.7 times about 6 points more. In Tirana the link is weak (correlation -0.09).
- **No single input explains the nights.** Mixing up the cleaning fee adds 0.2 points to the error, every other input less.
- **The predictions differ much less than real flats do.** Step 1 spreads the tuning flats by 5 points (standard deviation), in reality it is 23. How well a flat is run, its photos and its reviews are not in the inputs, and must not be.

## Choices

- **D has eight options, as many as B:** all of Europe or similar cities, each with four sets of slopes (step 1; step 1 and distance; step 1 and rent level; distance and rent level). "Only the level" is included, because a strongly held back Ridge model has no slopes.
- **The settings of step 1 were chosen with ratio 1,** the way the model is used.
- **The real ratio in Tirana** is the real price divided by the price of the tuned model from task 23, from folds that did not see the flat.
- **Predictions are kept between 0 and 1.**
- **`tune.py` had to change,** although the task names only `ml/europe.py` and `ml/tirana.py`. The nights model needs settings of its own.

## Is anything leaking?

- In step 1, the price inputs of the training flats come from price models that have seen prices, never nights, of the cities held back. Without even that, with everything fitted again inside each fold, the error is 15.80 instead of 15.78.
- Tests check that no flat has a say in its own nights, and that its real price does not reach its score.
- The test half was not opened.

## Good to know for later tasks

- `held_back_nights()` in `ml/tirana.py` gives D for each flat with ratio 1, `held_back_level()` gives E, and `held_back_baseline()` gives A. Tasks 26 and 27 need the version that ships.
- **For the leak hunt (task 36):** with E, five versions for nights have been scored on the tuning half. C was scored twice, for Europe and for similar cities.
- **If the baseline ships, amenities do not change the nights.** An upgrade (task 31) then earns more only through the price.
- **The baseline for 4 bedrooms comes from 2 flats** (task 15), so its nights mean very little.
- `ml/europe.py` also has a `held_back_nights()`, for cities. Import by module if you need both.
- `python tune.py` still removes `price_tirana`, and now `nights_tirana`. Run `python -m ml.tirana` after it.
- Notebook 03 was run with `JUPYTER_PREFER_ENV_PATH=1`, see the note of task 15.
