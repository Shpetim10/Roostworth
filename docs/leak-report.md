# Leak report (task 36, 28 December 2026)

**In short:** we found no real leak. No Tirana flat is hidden in the other cities, and no price or night of the test half reaches a model or a score. But two things make the price model look better than it is: the baseline is easier to beat than it should be, and we have too few independent areas to be as sure as our interval says.

The last column holds the decisions of 29 December 2026 (task 37). The rest of the report describes the state before the fixes of task 38.

| | Finding | Likely effect | My suggestion | Decision |
| --- | --- | --- | --- | --- |
| 1 | The baseline aims at a different error than the one we score | Gain in price 4.1 points, only 1.5 to 2.8 in a fairer comparison | Fix | **Fix.** Reported beside the scores. The baseline and the pass marks stay, they were fixed before the scores |
| 2 | Ten cells count like four, so the intervals are too narrow | Error unchanged, but we sound too sure | Fix (words only) | **Fix.** The wording is now in `docs/decisions.md`. More code cannot create more areas |
| 3 | `check_20.csv` shows the prices of 10 test flats | None on the scores so far | Fix before anyone opens it | **Fix.** The 20 flats were drawn again without the test half |
| 4 | We compared many versions on the same 123 flats | About 0.4 points for price, 0.2 for nights | Accept, and say it | **Accept.** The effect is small. No more versions on the tuning half before the final test |
| 5 | Some test flats are close to tuning flats, one may be a double | Probably small, cannot be measured now | Accept, and say it | **Accept.** A new division now would do more harm |
| 6 | Smaller points | Up to 0.6 points in Tirana, 1.3 in the other cities | Accept | **Accept.** Too small to change a decision |

All errors are averages on the tuning half (123 flats) with held-back cells, unless stated otherwise. "Points" are percentage points. A is the baseline, B is Tirana only, C is other cities without tuning, D is other cities with tuning, and E is step 1 plus only the level of Tirana.

## Findings

### 1. The baseline aims at a different error than the one we score

**Evidence.** We score in percent of the real price. That error punishes a guess that is too high more than one that is too low, so slightly low guesses win. The baseline is a plain median and does not use this. We multiplied each prediction by one number (0.87 to 0.97), chosen on the other folds only:

| Error in percent | As built | Times one number |
| --- | --- | --- |
| A Baseline | 25.3 | **22.7** |
| B Tirana only | 24.1 | 24.3 |
| D Other cities with tuning | 21.2 | **19.9** |

| Gain of D over A | Points | 95% interval |
| --- | --- | --- |
| Both as built (what we report) | 4.1 | 1.2 to 7.6 |
| Both times one number | 2.8 | -0.4 to 6.0 |
| Only A times one number | 1.5 | -1.5 to 4.0 |

**Effect.** D stays ahead, but pass mark 2 of task 19 is met only against the baseline as built. Neither of the two other intervals is above zero.

**Is it otherwise as strong as our rules allow?** Yes, nearly. Other medians were worse or about equal: whole city 29.3%, guests 28.7%, bedrooms and guests 27.0%, at least 8 or 12 similar flats 25.6%. Without distance zones it is 24.8%, which task 15 already reported.

**Smallest fix.** Keep the baseline and the pass marks, because they were fixed before the scores. Save the comparison "both times one number" beside them in `models/validation.json` and mention it in task 39 and on the Accuracy page. Do not put the number into the app: it makes the error in euros slightly worse (D 14.92 instead of 14.69).

### 2. Ten cells count like four

**Evidence.** The cells hold 55, 23, 16, 10, 6, 5, 4, 2, 1 and 1 flats. In an average over flats that is worth about 3.8 cells of equal size. Drawing so few cells again gives intervals that are too narrow. A second method switches the sign of the gain for whole cells, in all 1,024 ways. It shows how often luck alone would do as well:

| Gain | Points | Better in | As good by luck |
| --- | --- | --- | --- |
| Price, D over A | 4.1 | 7 of 10 cells | 3.5% |
| Price, D over B | 2.9 | 7 of 10 cells | 6.5% |
| Price, both times one number, D over A | 2.8 | 6 of 10 cells | 7.2% |
| Nights, E over A | 1.5 | 7 of 10 cells | 13.7% |
| Nights, D over A | 0.9 | 6 of 10 cells | 24.5% |

**What speaks for D.** We put the cells into five folds in 20 other ways. D beat A and B for price in all 20, with errors from 21.0% to 23.9% (average 22.3%). With one cell held back at a time it is 21.9%. So 21.2% is a slightly lucky division, and 22% is the better number to expect. For nights, E beat A in all 20 too.

**Smallest fix.** No code. In task 39 and on the Accuracy page, say "probably better", not "better", and that the interval rests on 10 areas, one of which holds 45% of the flats.

### 3. `check_20.csv` shows the prices of 10 test flats

**Evidence.** `ml/contract.py` draws the 20 flats of task 10 from all Tirana flats, before the halves exist. 10 of the 20 are now in the test half, and the file has a `rate_eur` column. No answer is filled in yet. We counted them without showing a price.

**Effect.** None on the scores: no model reads the file. But a person who sees these prices, and then changes a rule, brings the test half into the project.

**Smallest fix.** Leave out flats in the test cells when `write_check()` draws the 20, then draw the file again. If someone has already looked at it, write that in `docs/decisions.md`, and change no data rule because of a test flat.

### 4. We compared many versions on the same 123 flats

**How many.** For each of price and nights, D and B each tried 40 settings (8 options times 5 strengths), 160 in total. We scored 5 versions for price and 6 for nights. Some more were tried by hand and are only in the lab notes. Step 1 tried 41 settings per version and target, but only on other cities.

**Effect of the settings: none on the reported scores.** They are chosen again inside each fold. Without that, the errors would look better:

| | Best of 40 settings | Reported |
| --- | --- | --- |
| Price, D | 20.8 | 21.2 |
| Price, B | 23.1 | 24.1 |
| Nights, D | 18.8 | 19.6 |
| Nights, B | 20.1 | 23.6 |

**Effect of picking the best version: small.** This choice is not made inside the folds. Drawing the cells 1,000 times, the winner looks about 0.4 points too good for price and 0.2 for nights. This includes the simple version "step 1 times one number" (20.6%), which was tried afterwards.

**Mind the nights.** E was added after we had seen the other results. C has the lowest error (18.6) and wins 86% of the draws, but its level does not come from Tirana. If task 39 picks one of them, it should say that the choice was made after seeing the scores.

**Smallest fix.** None in code. Try no more versions on the tuning half before the final test.

### 5. Some test flats are close to tuning flats

**Evidence.** Whole H3 cells keep neighbours together, but not across a border. 34 of the 134 test flats have a tuning flat within 200 m, 10 within 100 m and 1 within 50 m. The middle distance is 334 m. One pair across the halves could be the same flat listed twice: 60 m apart, same rooms, 86% of their amenities shared.

**Effect.** The final test may look slightly easier than a flat in a new area. The possible double is 1 of 134 flats. Measuring more would need prices of the test half.

**Smallest fix.** None. A new division now would be worse than this. In task 62, also report the error without test flats that have a tuning flat within 200 m.

### 6. Smaller points

| Point | Evidence | Suggestion |
| --- | --- | --- |
| Step 1 is scored on cities without their cheapest and dearest 1% | 27.2% becomes 28.5% if those flats count too. Tirana flats are not cut this way | Mention it if we show the 27.2% |
| The price factor of 1.116 is measured once on the whole tuning half | Measured again without each fold it is 1.107 to 1.123, and D is 21.1% instead of 21.2% | Accept |
| Typical distance in `distance_relative` comes from all 257 flats | It uses positions only. With the tuning half alone D is 21.4%, E stays 18.9 points | Accept |
| Our scores use each flat's own cleaning fee and shortest stay | If the user keeps the start values of the form (8 euros, 1 night), D is 21.9% | Accept |
| Every flat we have was booked at least 10 nights and blocked at most 180 days | Both are only known after the year. Our scores hold for such flats only | Keep the sentence in the app |
| The limit of 180 days, the choice not to correct nights, and the comparison with the market were made with all Tirana flats, before the halves existed | `docs/units.md` lists them. The limit follows a simple rule and is the same for both halves | Accept, do not change them |
| The lock covers only `load_test()` | `features.parquet` and `flats.parquet` still hold the test prices for anyone who reads them directly. Today only `ml/contract.py`, `ml/features.py` and `ml/split.py` do. Apart from finding 3, none of them passes a test price on | Accept |

## What is fine, and how we checked

| Question | Answer | How we checked |
| --- | --- | --- |
| Is the test half used anywhere? | No | We removed all prices and nights of the 134 test flats in a copy and ran the split, baseline, price, nights, ranges and income again. The cells, the factor and every Tirana score were identical |
| Is a Tirana flat hidden under another city name? | No | All 399 raw rows inside the box are called Tirana. No row outside it is called Tiranë, Kamëz, Kashar or similar. The one exception is a broken Tirana row without a position, which is filtered out. The other Albanian cities are Durrës, Sarandë and Vlora, and the closest flat is 16.5 km from the box |
| Hidden under another `flat_id`? | None found | Every listing has one id and every id one listing. No Tirana flat with 16 or more amenities has the same rooms and amenities as a flat elsewhere. No tuning flat shares its 12 months with any other flat. Test flats were left out of that last check to keep them closed |
| Is the same flat in both halves, or in two sources? | No, apart from the pair in finding 5 | `flat_id` is unique in the final table, one source per flat. The halves share no id and no cell. No two flats across the halves have the same position |
| Does Tirana's typical price use the test half? | No | Baseline, correction and level use `load_tuning()` only. Confirmed by the run without test prices |
| Do the zone rents? | No | They are published rents in `data/reference/rent_zones.csv`. No flat is used |
| Does the factor? | No | Measured on 29 tuning flats, and the same after the test months were removed. The older 1.12, from all flats, is not in the code |
| Does the amenity list? | Only by counting names | The names were counted in all flats, but never compared with prices or nights |
| Does a flat's own price or nights reach its inputs? | No | Models take inputs by name from `ml/feature_list.json`. No input follows the price more than bedrooms do (0.60 in Tirana, 0.56 elsewhere) or the nights more than the cleaning fee (0.29 in Tirana). The cleaning fee is not in the price, and without it D is 21.1% |
| Is a banned input used under any name? | No | We read all 47 inputs: rooms, shortest stay, professional manager, cleaning fee, 30 amenities, distances, nearby places, distance zone and rent level. The number of reviews, blocked days and average stay stop before the input table |
| Is the nights model scored with a ratio of 1 everywhere? | Yes | Tuning, comparison, ranges and income all use 1. With random prices in place of the real ones, the nights of D and E did not change. Real ratios are only used for training on other cities, and for the scores marked `with_real_ratios` |
| Was `load_test()` called? | Not in the project | No code, notebook or earlier version calls it, except tests with made-up flats. `models/final_test.json` does not exist. A call typed by hand would leave no trace, so this cannot be proven |

## Not checked

- The settings search of step 1 was not run again. It uses no Tirana flat, and Tirana flats stop the training with an error.
- Whether prices in the two halves are alike. That would open the test half.
