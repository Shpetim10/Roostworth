# Task 5: load the calendars (25 December 2026)

`python -m ml.load` now also writes `data/raw/calendar.parquet` (1,121,063 rows) and adds a `calendar` entry per source to `manifest.json`.

## Counts

| Source | First month | Last month | Flats | 12 months | Fewer | Rows without a listing |
| --- | --- | --- | --- | --- | --- | --- |
| Kaggle | 2025-02 | 2026-01 | 95,162 | 90,090 | 5,072 | 0 |
| Tirana | 2025-12 | 2026-11 | 100 | 97 | 3 | 0 |
| Belgrade | 2025-12 | 2026-11 | 100 | 92 | 8 | 0 |
| Novi Sad | 2025-12 | 2026-11 | 100 | 96 | 4 | 0 |
| Sofia | 2025-12 | 2026-11 | 100 | 98 | 2 | 0 |
| Skopje | 2025-12 | 2026-11 | 100 | 100 | 0 | 0 |

308 of the 311 Tirana flats have 12 months in at least one source: 298 in Kaggle, 97 in the Tirana file, 87 in both.

No source, flat and month appears twice, so nothing was removed. The loader stops with examples if that ever happens.

## For task 7

- December 2025 and January 2026 are in both Kaggle and a city file for 361 flats (722 flat-months).
- `reserved_days` is the same in 87% of them for December and 81% for January.
- Money mostly differs. Where both versions show money, `revenue` is within 1% in 12% of flat-months and `rate_avg` in 14%. The city file's `rate_avg` is 3.6% above Kaggle's in the median flat-month, while `native_rate_avg` is about equal in the median.
- `vacant_days` plus `reserved_days` is always the number of days in the month, so blocked days have no column of their own here.
- `booked_rate_avg` times `reserved_days` matches `revenue` within 1%. `rate_avg` does so in only about half of the rows with bookings.

## Good to know

- 167 Kaggle listings have no calendar, none of them in Tirana.
- Most flats with fewer than 12 months stop early or start late. One Belgrade flat has a gap in the middle.
- The Tirana calendar file was made from a CSV in task 2.

## Checks behind the decisions of 25 December

Flats with 12 months, Tirana left out: 89,792 in Kaggle, 386 in the city files. These are evidence for task 7, not proof of what AirROI means.

| Check | Kaggle | City files |
| --- | --- | --- |
| Calendar booked days = `ttm_reserved_days` (within 1%) | 100% | 100% |
| Calendar vacant days = `ttm_available_days` | 100% | 100% |
| `ttm_avg_rate` = day-weighted mean of `rate_avg` (within 1%) | 100.0% | 100.0% |
| `ttm_avg_rate` = calendar revenue / booked days (within 1%) | 20% | 28% |
| `ttm_adjusted_occupancy` = reserved / (365 - blocked) (within 1%) | 69% | 98% |
| Calendar revenue = `ttm_revenue` (within 1%) | 42% | 35% |

- In months with every day booked, `rate_avg` equals `booked_rate_avg`. In partly booked months it does so in 47%.
- `ttm_avg_rate` x booked days is below `ttm_revenue` by 6% (Kaggle) and 4% (city files) in the median flat.
- Calendar revenue is below `ttm_revenue` by 3% in the median flat, and within 10% of it for about 90%. The cause is unknown.

For the price target, among the 77,348 entire homes with 12 months outside Tirana: none has zero booked nights, and 4% have fewer than 14, so their price is noisy. 27% are blocked for more than 90 days, 8% for more than 180, 1% for more than 270. Task 8 chooses the limit.

Changed for these decisions: `docs/decisions.md`, the prompts of tasks 8 and 9 in `docs/plan.md`, and `docs/data.md`. No code changed.

## Questions for AirROI

1. Why do the monthly revenues of a listing add up to less than its `ttm_revenue`?
2. Why do the Europe dataset on Kaggle and the city exports differ for December 2025 and January 2026?

