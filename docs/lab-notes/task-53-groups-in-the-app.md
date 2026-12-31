# Task 53: show the groups in the app (31 December 2026)

`/segment` now answers from the saved models. `/simulate` shows "You compete in" with the name of the group, its typical price and its typical stay. One sentence about the usual summer of Tirana stands at the year chart and in the panel of a hexagon.

## How it works, to explain aloud

1. `train.py` makes the 3 K-means groups of task 51 again and saves them in `models/clusters.joblib`: the scale of the five inputs, the average of each group, and its name, size, typical price and typical stay. No row of a single flat.
2. A new flat goes to the group with the closest average. That is how K-means decides too: all 1,499 flats get their own group back.
   One exception: a flat closer to the centre than any of ours counts as far away as our closest one (0.40 km).
3. The app first asks `/predict`, then sends the predicted price to `/segment`. All panels still change together.

## Choices

- **One sentence for all of Tirana, not one per distance zone,** as decided in task 50. The new field is `usual_summer` in `/season` and `/predict-grid`. It says 32% (29% to 36%), against 25% in an even year. A test checks that the twelve months on the screen give the same share.
- **The typical price comes from our Tirana flats, the typical stay from all cities.** In Tirana only 6 flats of group 3 have a known stay (task 51). The cards say so.
- **`train.py` stops if the groups are not the ones we named:** if `models/validation.json` recommends others, or if sizes or typical values differ.
- **The names are in `ml/clusters.py`,** each with one sentence of description. We wrote the sentences from the numbers of tasks 51 and 52. Please read them once.
- Below the cards the app says that not every word of a name has to fit the flat, and that an amenity that was not selected counts as missing.

## The hexagon at Skanderbeg Square

The groups use the logarithm of the distance, which grows without limit near the centre. Our closest tuning flat is 0.40 km from the square, but the middle of that hexagon only 0.14 km. So the distance outweighed everything else: a flat with 1 bedroom, 4 guests and 18 amenities was in "Small, many amenities" in 66 of the 67 hexagons, and in "Large, higher price" in this one.

You decided that such a flat counts as far away as our closest one. No group, name or figure changes, and no pin farther out than 0.40 km. We compared 49 made-up flats with the same flats in the six hexagons around it, and count how many are in the group they have in most of these:

| | Without the rule | With it |
| --- | --- | --- |
| Middle of the hexagon | 41 of 49 | 46 of 49 |
| Pin on the square | 38 of 49 | 46 of 49 |

The other 3 lie between two groups. These numbers were worked out once and are not saved.

## Checks

- The other four model files and both tables are the same as before, byte for byte.
- The saved groups have exactly the sizes and typical values of `models/validation.json`.
- The test half was not opened.
- Browser tests in six sizes and themes: name, both cards, example data, unknown stay, failure and retry, no money in the request, and two flats with the real models.
- Whole browser suite: 489 passed, 3 failed. All 3 are "keyboard controls work" in `e2e/flat-form.spec.ts`, known from tasks 44, 46, 48 and 49.

## Something to doubt

- **Few ticked amenities decide a lot.** The form starts with 3 of 30, and the middle flat has about 15. So the default flat, with 2 bedrooms, lands in "Small, few amenities, lower price". From about 9 amenities it is in "Large, higher price, shorter stays".

## What failed

- The browser test with a service that fails every third time (task 49) failed in all sizes. The app was right, the test was not: just after pressing "Update results" the marks are gone but the answer is not there yet, and the test stopped trying at that moment. The fourth question changed which request fails, so it showed now. The test now waits for the new figures before it stops.

## Good to know for later tasks

- **Task 68:** the card can use `name` of `/segment` and `usual_summer` of `/season`.
- **Task 73:** with example data the summer sentence is hidden, because a made-up number must not be labelled Real listings.
- The app shows 5.1 nights for group 1, the note of task 51 says 5.0. The middle is 5.05.

## Other files that had to change

- `api/examples/segment.json` was called "Central, ...", which task 51 found to be wrong. It has one of our names now. `season.json` and `predict-grid.json` got the new field.
- `tests/test_rent.py` checked that `/segment` still sends its example. It now checks `/explain`, which is still an example.
- `docs/runbook.md`: what to do if the groups change.
- `api/openapi.json` and `web/lib/api-types.ts` were generated again.
