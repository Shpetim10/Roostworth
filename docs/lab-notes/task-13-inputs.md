# Task 13: prepare the inputs (26 December 2026)

`python -m ml.features` writes `data/processed/features.parquet` (68,440 flats, 257 in Tirana) and `ml/feature_list.json`: 39 inputs for every city, 8 more for Tirana. It also prints five Tirana flats to check by eye. A second run gives the same files.

## Distance zones: the limits of the plan did not work

With 1.5 and 3.5 km, only 1 Tirana flat was in the edge zone, so task 14 could not put edge flats in both halves. Prices and nights were not looked at.

| Limits | Centre | Middle | Edge |
| --- | --- | --- | --- |
| 1.5 and 3.5 km (plan) | 229 flats, 10 cells | 27 flats, 14 cells | 1 flat, 1 cell |
| 1.0 and 2.0 km | 162 flats, 7 cells | 87 flats, 14 cells | 8 flats, 6 cells |
| **1.0 and 1.5 km (chosen)** | 162 flats, 7 cells | 67 flats, 9 cells | 28 flats, 15 cells |
| 0.75 and 1.5 km | 99 flats, 7 cells | 130 flats, 9 cells | 28 flats, 15 cells |

A cell on a border counts in two zones. There are 21 cells in total. Only 8 flats lie beyond 2 km, so the error for the edge says little about the real outskirts.

## Choices

- **`instant_book` is left out.** 82% of the Kaggle flats have no value. An optional input is used if every source fills it in for at least half of its flats. The other three are filled in for at least 91%.
- **30 of the 140 amenity names.** Things an owner knows about the flat, each listed by at least 5% of the flats outside Tirana. Left out are names that mostly show how carefully a host filled in the page (Hangers, Wine glasses), and seaside ones. The choice was made by hand. The names were counted in all flats, also in Tirana, before the split, but never next to a price or nights.
- **660 is worked out from the table,** not written into the code. It counts all 54 zones, Periferi too.
- **Typical distance of Tirana** (0.85 km) comes from all 257 flats, because there are no halves yet. It uses positions only, never prices.
- `listing_type` is not in the task, so it is no input. The plan has it in the contract of task 16, where it should be left out.

## Good to know for later tasks

- **Studios.** The sources leave their bedrooms empty. 5,268 small flats (5 in Tirana) now have 0, and 524 larger or unclear ones (2 in Tirana) stay empty. The evidence is in `docs/decisions.md`. It comes from 43 homes in the city files, because the Kaggle file has no titles.
- **`ml/contract.py` has one more filter:** flats of other cities more than 100 km from the middle of their city. It drops 6, so `flats.parquet` has 68,440 flats and not the 68,446 in the note of task 9. The Tirana rows did not change. The task did not name this file, but the filter belongs there because every filter is counted in `filters.json`.
- The typical distance to the centre runs from 0.3 km (Colmar) to 22 km (rural districts). "City" is sometimes a county.
- `distance_zone` is text. All other inputs are numbers.
- Whether places in OpenStreetMap are complete outside the centre is still not known (task 6). Parks are mostly small green patches.

## What failed on the way

- The first run stopped at 4 flats without an amenity list. They now stay empty instead of counting as "has nothing".
- The first test for whole amenity names did not notice a match on parts of a name, because "Dryer" and "Hair dryer" differ in capitals. It now uses "Cable TV" and "Pool table".
- The new 100 km filter broke the test for flats near Tirana: its made-up town was thousands of km from the flat. The town was moved. The checks of the test are the same.
