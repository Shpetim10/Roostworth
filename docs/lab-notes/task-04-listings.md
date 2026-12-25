# Task 4: load all listings (25 December 2026)

`python -m ml.load` writes `data/raw/listings.parquet` and `manifest.json`.

## Counts

| Source | Rows and flats | Tirana | Also in Kaggle |
| --- | --- | --- | --- |
| Kaggle | 95,329 | 299 | |
| Tirana | 100 | 100 (none outside the box) | 88 |
| Belgrade | 100 | 0 | 62 |
| Novi Sad | 100 | 0 | 76 |
| Sofia | 100 | 0 | 45 |
| Skopje | 100 | 0 | 93 |

95,829 rows, 95,465 different flats, 311 different Tirana flats.

## Why Kaggle has 95,329 listings and not 95,882

95,882 is the number of different values in the id column. 553 of them are not ids but pieces of titles: a line break inside a title cut 504 records into two or more pieces (569 extra rows). The 16 repeated rows are all among these pieces, so no real listing appears twice. All sources together are 95,329 + 136 = 95,465, not 95,882 + 136 = 96,018.

## Missing columns

- Kaggle: `exact_location`, `ttm_avg_length_of_stay`.
- City files: `country`, `city`. Each file is one city, so both are set in `data/sources.json` (spelled as in Kaggle) and filled in by `ml/load.py`. Task 9 lists both and task 20 groups by city.

## Tried and learned

- The broken pieces were not repaired. Most are shifted by one column and have lost `listing_type`.
- A plain hash as `flat_id` can be reversed by trying every listing id, so the ids are random and kept in the id map.
- One broken record is a Tirana flat (city name "Tirana", position found only in the shifted piece). Its row has no position, so `is_tirana` is false. It has no price or nights, so the task 9 filters drop it.
- One Novi Sad flat has an empty Kaggle row for the same reason, so task 7 can compare 75 flats there, not 76.
