# Task 27: predict yearly income (28 December 2026)

`python -m ml.income` combines price and nights into a yearly income with a low and a high value, measures how often the range holds on the tuning half, and writes `income` in `models/validation.json` (about 30 seconds). A second run gives the same file.

**In one sentence:** the ranges hold about as often as they should, but the likely income is no better than the simple rule by more than luck could explain, because nobody can predict the nights well.

## How it works, to explain aloud

1. Likely income is likely price x likely nights x 365.
2. For each tuning flat we know two errors: how far its real price and its real nights were from the prediction. Both come from folds that did not see the flat. They stay together as a pair.
3. We draw 1,000 pairs (seed 42) and apply each one to the flat we want to predict. That gives 1,000 possible incomes.
4. Low is the 10th percentile of them, high the 90th.

The price error is a factor, the nights error a number of points, both as in task 26. Nights use a price ratio of 1.

## Result on the tuning half

123 flats, five folds of whole H3 cells. The intervals come from drawing the 10 cells again 1,000 times (seed 42). Half of the flats really earn less than 5,018 euros a year.

| | Average error in euros | Gain over the baseline |
| --- | --- | --- |
| Baseline: simple rule for price and nights | 4,433 (2,900 to 4,988) | |
| **Tuned price, nights from the baseline (used for now)** | **4,562 (2,902 to 5,121)** | **-129 (-295 to 156)** |
| Tuned price, nights with only the level of Tirana | 4,233 (2,965 to 4,699) | 201 (-195 to 526) |
| Tuned price, tuned nights | 4,410 (3,261 to 4,844) | 23 (-425 to 185) |

| | Inside, in percent | Second, less strict way | Typical width when measured | Typical width in the app |
| --- | --- | --- | --- | --- |
| Nights from the baseline | 88.6 (82.9 to 100) | 76.4 (59.4 to 91.1) | 12,041 euros | 12,101 euros |
| Nights, only the level | 83.7 (78.3 to 89.5) | 78.0 (66.3 to 88.6) | 10,192 euros | 10,829 euros |
| Tuned nights | 80.5 (73.0 to 85.4) | 77.2 (67.1 to 84.3) | 10,155 euros | 10,700 euros |

The two ways to measure are those of task 26. The 88.6 is too flattering for the same reason: without the largest cell only 68 flats are left to learn from.

## What we learned

- **The better price does not reach the income.** If we knew the real nights, the tuned price would bring the error down to 1,655 euros, against 2,061 with the baseline price. The rest of the error is nights.
- **No version beats the baseline for certain.** Every interval of the gain includes zero. Correcting only the level looks best, as in task 25, but that can be luck.
- **Errors of price and nights are almost unrelated** in our 123 flats (correlation -0.05 to -0.08). Pairs still matter: multiplying the two lows and the two highs would give ranges about 16,100 to 18,600 euros wide, with 91% to 94% inside.
- **Flats that earn most are the weak spot.** Of the fifth with the highest real income only 52% are inside, in all three versions. Most of the misses are above the range. The app must not sound sure about very good flats.
- **On average we predict too little,** by 370 to 548 euros. The baseline does so by 661.
- **The low end is sometimes exactly 0 euros,** for 10 to 18 of the 123 flats with the errors the app will use, and for 67 when measured with nights from the baseline. It comes from nights, which cannot go below 0. No flat in our data really earned 0, because all had at least 10 booked nights.

## Checks

- Tests: order for 500 made-up flats, a worked example, the errors of one flat stay together, no flat has a say in its own range, two runs give the same file.
- The range is not adjusted afterwards to reach 80%.
- The test half was not opened.
- The numbers about real nights, the correlation, multiplying, the fifths, the average and the zeros were worked out once for this note and are not saved.

## Good to know for later tasks

- **Task 39:** the choice of nights also decides the income. Afterwards change `NIGHTS_VERSION` in `ml/income.py` if needed. It only marks which table is in use.
- **For the app (tasks 40 and 41):** save the result of `paired_errors()` for the shipped versions, with predictions from `held_back()` and `settle_again()`, then call `income_range()`. Income is in the currency of the rate, so convert once.
- **Run `python -m ml.income` after `python -m ml.tirana`** if anything in step 1 or 2 changes.
