# Task 23: adapt the price model to Tirana (27 December 2026)

`python -m ml.tirana` compares the four versions (under 10 seconds). It writes `price_tirana` in `models/validation.json` and the chosen settings in `ml/best_params.json`. A second run gives the same files.

**In one sentence:** the other cities teach the model which flats are dearer than usual, and the tuning half teaches it how expensive Tirana is.

## Result on the tuning half

123 flats, five folds of whole H3 cells. The intervals come from drawing the 10 cells again 1,000 times (seed 42).

| | Error in percent | Error in euros |
| --- | --- | --- |
| A Baseline | 25.3 (21.6 to 32.6) | 17.03 (11.3 to 30.0) |
| B Tirana only | 24.1 (20.3 to 33.4) | 17.36 (12.5 to 30.4) |
| C Other cities without tuning, Europe | 130.5 (114.1 to 146.7) | 62.81 (57.6 to 67.9) |
| C Other cities without tuning, similar cities | 24.6 (20.6 to 33.9) | 16.67 (11.1 to 29.3) |
| **D Other cities with tuning** | **21.2 (18.9 to 27.6)** | **14.69 (9.8 to 27.8)** |

| Gain of D over | Percentage points | Euros |
| --- | --- | --- |
| A Baseline | 4.1 (1.2 to 7.6) | 2.34 (-0.6 to 3.2) |
| B Tirana only | 2.9 (0.1 to 7.5) | 2.67 (1.6 to 3.5) |
| C Similar cities | 3.4 (0.8 to 8.4) | 1.97 (0.2 to 3.1) |

D beats A, B and C. For price, pass marks 1 and 2 of task 19 are met. Mark 3 needs the ranges of task 26. The gain over B is only just above zero.

| Error in percent | Flats | A | B | D |
| --- | --- | --- | --- | --- |
| Centre | 77 | 24.2 | 22.4 | 19.5 |
| Middle | 32 | 27.3 | 26.7 | 24.0 |
| Edge | 14 | 27.4 | 27.8 | 24.4 |

## What D uses

- **All of Europe, not similar cities.** Better in all four combinations of inputs, by about 1.5 to 2 points, and chosen in all five folds.
- **`zone_rent_level` stays, but only just.** It lowers the error from 21.0% to 20.8%. It was chosen in three of five folds.
- **Nearby places are left out.** They raise the error a little.

These three comparisons use the error on the cells that also chose the strength of the Ridge model, so they are slightly too good. The 21.2% in the result is not.

## What we learned

- **Nearly all of the gain is the price level.** Step 1 times one number for Tirana (the median of what is left over) has an error of 20.6%, as good as D: the difference is 0.6 points (-1.2 to 1.8). This was tried after seeing the result, so it was not made one of the versions.
- **The rent level has an unexpected sign.** In the correction, a higher rent level makes a flat slightly cheaper: 3% per standard deviation. Drawing the cells again gives the opposite sign in 17% of the draws, so this is probably chance. It would look odd as a reason on the screen (task 32).
- **The distance takes back a part of step 1.** Step 1 says that flats become cheaper away from the centre, the correction makes this weaker. Together, the same typical flat costs about 41 euros in the centre, 40 in the middle and 38 at the edge.
- **Cheap flats are predicted too high, dear ones too low.** Under 35 euros the prediction is 33% too high on average (18 flats), above 75 euros 28% too low (19 flats).

## Is the gain luck?

- Without any one of the 10 cells, D still beats A by 2.9 points or more and B by 1.5 or more.
- Without the two most expensive flats, the errors are 24.5% (A), 23.3% (B) and 20.5% (D).
- D is closer than A for 59% of the flats, and closer than B for 63%.

But 10 cells are few, and one of them holds 55 of the 123 flats. The intervals are rough.

## Choices

- **B has eight options, as many as D:** only the rooms or all details of a flat, with or without rent level, with or without nearby places. Rooms and distance alone won.
- **`distance_zone` is not an input,** because the distance itself is.
- **Older Tirana prices** carry the factor of 1.116 from task 14. The typical price of the other cities does not, because C may not know anything about Tirana.

## Good to know for later tasks

- `held_back_rate()` gives the prediction of each flat for the ranges (task 26) and the income (task 27). `fit_rate()` and `predict_rate()` with the saved settings give the model that ships (task 40).
- **`python tune.py` rewrites `ml/best_params.json` and removes `price_tirana`.** Run `python -m ml.tirana` after it. Task 40 should put both in the order of the runbook.
- `draw_cells()` and `with_interval()` can be used again for the nights in task 25.
