# Task 64: the ten worst errors (1 January 2027)

The team asked Claude Code to write the draft of `docs/failures.md`. The task is done when one of us can present a failure in our own words.

## How the reasons were found

- Read from `models/final_test.json`: the flats, prices, ranges, nights and the baseline.
- Counted on the tuning half: how many flats with the same bedrooms cost more or less.
- What raised a prediction: `final_test.json` has no positions, so each flat was put at the places of all tuning flats in its distance zone, and the saved price model was asked for its reasons there. The middle value counts.
- **This comes close to the real predictions.** For 9 of the 10 flats the saved prediction lies between the lowest and the highest one found this way. For number 10 it is 73.30 euros, and the highest found is 71.40. We do not know why.
- This was a single check, not a saved script. The test half and `quiz.json` were not opened, and no model changed.

## What we learned

- **Size is the largest single cause.** For number 1, guests, bedrooms and baths together multiply the price by about 2.2, for number 2 by about 2.0.
- **The simple rule was closer for 6 of the 10** (numbers 3, 4, 5, 8, 9 and 10). That sounds worse than it is: these flats were chosen because our model was wrong there. Over all 134 flats our model is ahead, 25.6% against 27.3%.
- **Without number 1** the error over all flats would be 24.5% instead of 25.6%. We report 25.6%.
- In euros, number 6 is the largest error of the ten: 117 euros too low.

## Good to know for later tasks

- **Task 65:** the order is the same as `worst_flats` in `models/model_report.json`. The last column of the table is written to be shown as it is.
- **Task 81:** number 1 suits question 3 best. It is the largest error, and the reason can be shown with numbers.
