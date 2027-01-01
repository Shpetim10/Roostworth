# Task 62: the final test script (1 January 2027)

`ml/evaluate.py` scores the four versions on flats no model has seen. **The final test has not run. Only the dry run has.**

## The two ways to run it

| | `python -m ml.evaluate --dry-run` | `python -m ml.evaluate --final` |
| --- | --- | --- |
| Plays the test half | One fold of the tuning half: 14 flats in 4 cells | The real test half: 134 flats in 11 cells |
| Learned from | The other 109 tuning flats | All 123 tuning flats |
| Version in the app | Learned again without the fold | The saved files that the app loads |
| Writes to | `downloads/dry_run/` | `models/` and `data/processed/` |
| How often | Any time, about 15 seconds | Once |

**The numbers of the dry run are not results.** 14 flats are far too few, and 8 of them are at the edge, our weak spot. It only shows that no part is missing. That fold was taken because it is the only one with flats in all three distance zones.

## What `--final` does, in order

1. It stops if `models/final_test.json` exists.
2. It checks that the saved models are the files of `train.py`, and that they predict the same as models trained again with today's code and data.
3. It asks for YES. Until then the test half is closed.
4. It opens the test half, scores, and locks it again.
5. It writes the three files only when everything is ready, `final_test.json` last. If it crashes before that, nothing is written and no result was shown, so it can run again after a fix.

## What is measured

- The price in euros and percent, nights in points, income in euros. Each with a 95% interval from drawing whole cells again 1,000 times.
- The gain over the baseline and over Tirana only, how often the ranges hold, the errors per distance zone, and the ten worst flats in percent.
- **Three things the task does not name, because earlier decisions ask for them.** The pass marks of task 19. The second comparison `times_one_number` of task 38. The errors without test flats closer than 200 m to a tuning flat (finding 5 of the leak report).
- **Two more versions, only in `final_test.json`:** similar cities without tuning, and nights with slopes.

## Choices

- **"Other cities with tuning" is the version in the app.** Its price is tuned, its nights only have the level of Tirana corrected, as decided in task 39.
- **"Other cities without tuning" uses all of Europe,** as in task 23. Its price error will be very large, because it brings the price level of other cities. In the chart of task 65 it will dwarf the other three.
- **The interval of a zone draws only the cells of that zone.** With one cell it has no width. That does not mean we are sure.
- **The quiz draws up to 60 flats by chance** from those the form can describe. Prices and errors have no say.
- **`/quiz` takes an optional `number`.** The app can then shuffle the numbers from 1 to `total`, so no flat comes up twice. This adds to the contract and changes no field.

## Checks

- Twenty numbers of the dry run were compared with the functions that measured tasks 23 to 27, on the same 14 flats. All are equal. They are the four errors of four versions, the three shares inside the ranges, and the second comparison of the tuned price.
- A made-up set of six flats, with answers worked out by hand.
- The whole final test ran on made-up data, with a second run refused, five other answers in place of YES, models that do not fit the data, and a crash before the end.
- The script was broken on purpose in eight places. A test failed each time.
- The test half was not opened.

## Good to know for later tasks

- **Task 63:** merge everything, run the dry run once more, then `--final`. Commit `models/final_test.json` and `models/model_report.json`. Give `data/processed/quiz.json` to your teammate by hand.
- **Task 64:** each of the ten worst flats in `final_test.json` has its rooms, amenities, fee, real nights and predicted nights. `model_report.json` has the same flats in the same order.
- **Task 65:** the pass marks and `times_one_number` are only in `final_test.json`. The wording "probably better" is in `docs/decisions.md`.
- **Task 66:** until the final test has run, `/quiz` answers 503 with `not_built`. To build the screen earlier, use `api/examples/quiz.json`.

## Other files that had to change

- `ml/tirana.py`: the inner part of `held_back_times_number()` is now `times_number()`, because the final test needs it too. The scores are the same.
- `ml/contract.py`: the path of the quiz, because the service reads it too.
- `.gitignore`: `data/processed/quiz.json`.
- `api/main.py`: `/quiz` was the last answer with made-up numbers, so the code that sent examples is gone.
- `web/app/api/[...path]/route.ts`: the app dropped everything after the `?` on the way to the service, so `/quiz?number=7` would have given any flat. Tested in `web/lib/api-route.test.ts`.
- `tests/test_examples.py` and `tests/test_rent.py` checked that `/quiz` sends its example. The example file is still checked, and `/quiz` is now tested in `tests/test_evaluate.py`. `tests/test_rent.py` checks `/predict` in its place.
