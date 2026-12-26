# Task 13: prepare the inputs (26 December 2026)

`python -m ml.features` writes `data/processed/features.parquet` (68,446 flats, 257 in Tirana) and `ml/feature_list.json`: 39 inputs for every city, 8 more for Tirana. It also prints five Tirana flats to check by eye. A second run gives the same files.

## Needs a decision

**Only 1 Tirana flat is in the edge zone.** With the limits of the task (1.5 and 3.5 km):

| Zone | Flats | H3 cells |
| --- | --- | --- |
| centre | 229 | 10 |
| middle | 27 | 14 |
| edge | 1 | 1 |

Task 14 wants flats of all three zones in both halves. That is impossible with one edge flat. It also leaves the baseline and the "error per distance zone" without an edge. The limits were not changed. Other limits would give:

| Limits | Centre | Middle | Edge |
| --- | --- | --- | --- |
| 1.0 and 2.0 km | 162 flats, 7 cells | 87 flats, 14 cells | 8 flats, 6 cells |
| 1.0 and 1.5 km | 162 flats, 7 cells | 67 flats, 9 cells | 28 flats, 15 cells |
| 0.75 and 1.5 km | 99 flats, 7 cells | 130 flats, 9 cells | 28 flats, 15 cells |

A cell on a border counts in two zones. Prices and nights were not looked at.

## Choices

- **`instant_book` is left out.** 82% of the Kaggle flats have no value. An optional input is used if every source fills it in for at least half of its flats. The other three are filled in for at least 91%.
- **30 of the 140 amenity names.** Things an owner knows about the flat, each listed by at least 5% of the flats outside Tirana. Left out are names that mostly show how carefully a host filled in the page (Hangers, Wine glasses), and seaside ones. The choice was made by hand. The names were counted in all flats, also in Tirana, before the split, but never next to a price or nights.
- **660 is worked out from the table,** not written into the code. It counts all 54 zones, Periferi too.
- **Typical distance of Tirana** (0.85 km) comes from all 257 flats, because there are no halves yet. It uses positions only, never prices.
- `listing_type` is not in the task, so it is no input. Task 16 has it in the contract.

## Good to know for later tasks

- **Bedrooms are empty for 5,790 flats, 7 of them in Tirana.** They are probably studios: only 3 flats have a 0, and the empty ones take fewer guests (2.7 on average) than flats with one bedroom (3.1). Nothing in the data confirms it, so they stay empty. If a model fills them with the median, it learns that studios are two-bedroom flats, while the app sends 0 for a studio.
- **Five flats of other cities lie more than 100 km from their centre,** one 9,185 km (Saint-Paul). Their positions or city names are wrong. They were not dropped, because no rule covers them, but they can pull a Ridge model.
- The typical distance to the centre runs from 0.3 km (Colmar) to 22 km (rural districts). "City" is sometimes a county.
- `distance_zone` is text. All other inputs are numbers.
- Whether places in OpenStreetMap are complete outside the centre is still not known (task 6). Parks are mostly small green patches.

## What failed on the way

- The first run stopped at 4 flats without an amenity list. They now stay empty instead of counting as "has nothing".
- The first test for whole amenity names did not notice a match on parts of a name, because "Dryer" and "Hair dryer" differ in capitals. It now uses "Cable TV" and "Pool table".
