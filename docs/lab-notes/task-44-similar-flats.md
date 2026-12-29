# Task 44: similar flats (29 December 2026)

`/similar` is real, and `/simulate` shows its 15 flats in a table and on a small map. The number in the table is the number on the map.

## How "similar" is measured

`ml/similar.py` compares the flat with every tuning flat in eight things: bedrooms, guests, beds, baths, shortest stay, cleaning fee, number of amenities that differ, and kilometres from the pin.

- **Each difference is divided by the typical difference between two of our flats,** then they are added up. Typical is 0.6 bedrooms, 1.8 guests, 8 amenities or 1 km.
- **Bedrooms count three times, the other seven once.** Prices and nights play no part in the choice.
- **Why three:** with equal weights, the default flat (2 bedrooms) got only 5 to 7 matches with two bedrooms, at four different pins. With 3 it gets 14 or 15. Above 3 almost nothing changes for it. The matches are 0.1 to 0.3 km further away on average. This was judged on bedrooms and distance in the tuning half, not on prices.
- **An unknown value counts as one typical difference.** So a flat with a gap in its data is neither hidden nor preferred.
- The professional manager is left out. No tuning flat is known to have one.

## Choices

- **The real flats stay out of Git,** because the repository is public. The service reads `features.parquet` through `load_tuning()`. If the file is missing, `/similar` answers 503 with `not_built` and everything else works. Nothing new is saved by `train.py`.
- **Positions are rounded before the distance is measured.** With exact distances from a few pins, anyone could work out the address.
- **The small map takes its background from `web/lib/map-style.ts`,** the style of the large map, so both look the same. It leaves out names and street detail and stops at zoom 16. The large map did not change.
- Numbers on the map are HTML. So the small map needs no font file.

## Checks

- On the real data, all 121 tuning flats the form can describe find themselves first. The other 2 have no bedrooms and guests.
- An answer takes about 2 milliseconds, and loading the flats once 0.1 seconds.
- The test half was not opened.
- One test first expected a flat with two unknown details to come first. That was wrong: a flat with a known, matching size can be nearer. The test now checks the rule itself.

## Good to know for later tasks

- **Few ticked amenities lead to listings with few amenities.** The default flat has 3, and about 7 of its 15 matches were booked under 15% of the year. The weight of bedrooms does not change that. Ticking what the flat really has gives better matches.
- **Large flats still get smaller matches.** The tuning half has only 5 flats with three bedrooms and 2 with four. A flat with three bedrooms gets 2 of the 5, and mostly flats with two bedrooms.
- **Flats about 100 m apart can cover each other's number** until the user zooms in.
- **Task 49:** the section waits for its own answer, separately from the prediction, and keeps the old list dimmed meanwhile.
- `e2e/flat-form.spec.ts`, "keyboard controls work", fails now and then. It also failed in 7 of 18 runs on the commit before this task. On `main` without this task it failed in 10 of 12 runs on the small screen, waiting for "Studio" after a key press.

## Other files that had to change

- `tests/test_examples.py` still checks the example file of `/similar`.
- `web/e2e/rent-estimate.spec.ts` (task 57) now answers `/similar` with the example file, because `/simulate` asks for it.
- `api/openapi.json` and `web/lib/api-types.ts` were generated again. No field changed.
