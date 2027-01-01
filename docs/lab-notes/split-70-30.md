# A 70/30 split, tried after the final test (1 January 2027)

The team asked why we do not use 70% of the Tirana flats to adapt the model and 30% to test it, and asked Claude Code to try it.

**The official result stays 25.6%.** This was a side experiment. No model, no data and no saved result changed, and the script is not in the repository.

**It opened the test half a second time, with the permission of the team.** Only averages were printed, no single flat.

## Result

Average price error in percent of the real price. In brackets: 95% interval.

| | Official test, 123 to adapt and 134 to test | One 70/30 split, 179 and 78 | 100 splits with 48/52, average | 100 splits with 70/30, average |
| --- | --- | --- | --- | --- |
| Baseline | 27.3 | 25.8 (18.7 to 31.3) | 27.2 | 24.7 |
| Tirana only | 26.8 | 23.5 (19.5 to 31.4) | 26.6 | 23.4 |
| **Other cities with tuning** | **25.6** | **21.8 (17.3 to 26.2)** | **24.4** | **22.6** |

## How it was done

1. The official split was scored again first. It gave 27.34, 26.78 and 25.62, the same as `models/final_test.json`.
2. Splits are by whole areas, balanced over distance zone and bedrooms as in task 14. Prices were not used. The one 70/30 split is the best balanced of them, the 100 splits are the 100 best balanced.
3. Every choice of a version was made again on the flats it may learn from.

## What we learned

- **More flats alone help little.** On the same test flats, about 180 flats to adapt instead of 123 lowered the error by 0.4 points on average, and in 56 of 100 splits. The rest of the drop comes from which areas are learned from and which are tested. We did not separate the two.
- **Our official split was a bit unlucky.** Splits of the same kind give 24.4% on average, 90% of them between 22.9% and 26.5%. The 21.2% of the tuning half was lucky.
- **The model beat the baseline in all 100 splits with 48/52,** and in 85 of 100 with 70/30.
- **With more Tirana flats, the other cities matter less.** With 70/30 the model beat Tirana only in 53 of 100 splits, with 48/52 in 81.

## Why 21.8% does not replace 25.6%

- It is not an independent test. 48 of its 78 test flats helped us to build the model, and we had already seen the result of the other 30.
- The 100 splits use the same 257 flats again and again. They support the result, but they are not 100 proofs.
- With 78 flats in 6 areas, the interval is wider.

## Before that, on the tuning half only

40 splits of the 123 tuning flats, about 30% held back, the same flats each time. With 40, 60 and about 87 flats to learn from, the error was 27.0, 26.0 and 25.3%. This pointed the same way: more flats help, but little.

## Good to know for later tasks

- **Task 81:** this fits question 4, what we tried and what it taught us.
- With new Tirana flats, adapt with all 257 and test on the new ones.
