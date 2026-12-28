# Task 36: hunt for leaks (28 December 2026)

The result is in `docs/leak-report.md`. No code, data or saved score was changed.

**In one sentence:** the scores do not leak, but the lead of our price model over the baseline is less certain than it looks.

## What we tried

- **A copy without test prices.** All prices and nights of the test half were blanked, also in the calendar, and the steps after the inputs were run again. If a score had used them, it would have changed. This is stronger than reading the code.
- **Experiments on the tuning half:** other baselines, other folds, the factor and the typical distance without the held-back flats, step 1 without the cleaning fee, and random prices for the nights.
- **Doubles** were searched by position, rooms and amenities. Prices and nights of test flats were never compared.

The scripts were temporary and are not in the repository.

## What failed on the way

- Choosing the number for finding 1 with all choices made again inside each inner fold did not work: too few cells were left. The options are chosen once per fold there, as in `ml/ranges.py`.

## What we learned

- **An error in percent rewards low guesses.** Compare two models only if both, or neither, use that.
- **Count the cells, not the flats.** One cell with 55 of 123 flats makes the other nine matter little.
- **The cleaning fee does not help in Tirana.** Without it in step 1, D is 21.1% instead of 21.2%. We saw this after the scores, so it is no reason to remove it now.

## Good to know for later tasks

- **Task 38:** findings 1 and 3 need code, finding 2 only words.
- **Task 62:** also report the error without test flats that have a tuning flat within 200 m.
