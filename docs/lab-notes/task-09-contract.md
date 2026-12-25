# Task 9: write the data rules (26 December 2026)

`python -m ml.contract` writes `data/processed/flats.parquet` (68,446 flats), `data/processed/filters.json` and `downloads/check_20.csv`. A second run gives the same files.

## Which text was followed

The prompt used for this task was older than the decisions of 25 December in three points. The decisions were followed:

- **Source.** Kaggle where a Tirana flat has 12 months, otherwise the city file. Other cities: Kaggle only. The prompt said the newest source first.
- **Factor.** Prices are saved without the factor for older Tirana prices. Task 14 measures and applies it.
- **Blocked days.** More than 180 drops a flat. The prompt did not mention it.

Three open points are now in `docs/decisions.md`: what "around Tirana" means, `avg_stay`, and `flats.parquet` in Git.

## Flats after each filter

| Filter | Tirana dropped | Tirana left | Others dropped | Others left |
| --- | --- | --- | --- | --- |
| Rows read | | 399 | | 95,430 |
| One row per flat | 88 | 311 | 276 | 95,154 |
| Only in a city file | | | 124 | 95,030 |
| Not an entire home | 37 | 274 | 13,603 | 81,427 |
| Fewer than 12 months | 3 | 271 | 4,431 | 76,996 |
| Missing rate or nights | 0 | 271 | 0 | 76,996 |
| Blocked more than 180 days | 14 | 257 | 6,155 | 70,841 |
| Rate outside 5 to 500 euros | 0 | 257 | | |
| Within 10 km of the Tirana box | | | 0 | 70,841 |
| Cheapest and dearest 1% | | | 1,774 | 69,067 |
| City with fewer than 100 flats | | | 878 | **68,189** |

361 other cities are left. Belgrade (254), Novi Sad (137), Sofia (258) and Skopje (202) are among them.

## Good to know

- The 504 broken Kaggle records have no room type, so "not an entire home" counts them. One is a Tirana flat without a position.
- The 1% limits are percentiles of each city, so the number of flats is rounded up: a city of 110 loses two at each end. A city needs 104 flats before the cut to stay in.
- 248 Tirana flats come from Kaggle and 9 from the city file. The 9 were booked less (median 14% of nights against 34%), which is too few flats to say why.
- `instant_book` is missing for 204 of 257 Tirana flats and 82% of the others. Task 13 should think twice before using it.
- Odd values were kept, because no rule covers them: up to 41 bedrooms, 60 beds and 1,000 minimum nights, all outside Tirana.
- The contract recognises a wrong unit by comparing income with price times nights, by the Tirana limits, and by the median price of a city (10 to 1,000 dollars). If dollars became euros in both price and income, it would not notice, because the numbers stay plausible.
- `check_20.csv` is not overwritten once someone has filled in an answer. Delete it to draw it again.
- Its prices are yearly averages without the factor and without the cleaning fee. Airbnb shows today's price, so expect Airbnb to be higher.

## What failed on the way

Four new tests failed at first because the made-up sample was wrong: whole-number prices, and one flat instead of two in the 1% cut. The rules were not changed.
