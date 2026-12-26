# Task 14: lock away half of the Tirana flats (26 December 2026)

`python -m ml.split` writes `data/processed/test_cells.json` and `data/processed/price_factor.json`, and prints the tables below. A second run gives the same files.

## The halves

| | Tuning | Test |
| --- | --- | --- |
| Flats | 123 | 134 |
| Cells | 10 | 11 |
| Centre / middle / edge | 77 / 32 / 14 | 85 / 35 / 14 |
| Studio / 1 / 2 / 3 / 4 bedrooms / unknown | 2 / 79 / 33 / 5 / 2 / 2 | 3 / 87 / 34 / 8 / 2 / 0 |

- **How balance is measured.** The difference between the halves in number of flats, added up over every pair of distance zone and bedrooms. The chosen division has 23, the middle one of the 1,000 has 97.
- **Prices and nights cannot influence the choice.** Those columns are not read from the file when the cells are chosen, and a test replaces them with random numbers and expects the same cells.
- **Whether prices in both halves are alike was not checked,** because that would open the test half.

## The factor

1.116, from 29 tuning flats with 12 months in both sources. The 95% interval is 1.09 to 1.15, both when flats and when whole cells (7) are drawn again. The decision expected about half of 74 flats. It is fewer because 45 of the 74 are in the test half.

`docs/units.md` asks to check again that nights need no factor. On the same 29 flats the median difference is 0.3 percentage points of a year, so nights stay as they are.

The loaders apply the factor. `features.parquet` keeps the prices of the source, so running the split again cannot apply it twice.

## Good to know for later tasks

- **Read Tirana flats only through `load_tuning()`.** `features.parquet` still holds all flats, test half included, and its prices have no factor. The lock protects against mistakes, not against someone reading the file directly.
- **Five folds will be uneven.** One tuning cell (881ed4031bfffff) holds 55 of the 123 flats, and only 4 tuning cells have centre flats. At least one of the five folds has no centre flat. Report errors per flat over all folds, not the average of the folds.
- **The edge is thin:** 14 flats in each half. An error for the edge alone says little.
- The typical distance of Tirana in `distance_relative` still comes from all 257 flats (task 13). It uses positions only.
- With the full Tirana data the script draws new halves. After the final test that must not happen.
