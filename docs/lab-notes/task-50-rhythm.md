# Task 50: group flats by rhythm (31 December 2026)

`python -m ml.clusters` compares the groups and saves them under `rhythm` in `models/validation.json` (half a minute). The groups have numbers, no names.

**In one sentence:** a flat has no rhythm of its own that we can rely on, so there are no groups, and the simple rule of the plan stays as one number: 32% of the booked nights in Tirana are in June to August.

## How it works, to explain aloud

1. Input: 1,186 flats, 99 of them from the tuning half of Tirana and 1,087 from six city-break cities. Flats booked under 10% of the year are left out.
2. Each month is divided by the flat's own average. 2 means twice as full as usual.
3. K-means and Ward make 2 to 6 groups.
4. We draw the flats again 50 times and make the groups again. The adjusted Rand index says how well they agree with the first groups: 1 is the same, 0 is chance. Below 0.8 is not stable.

## Stability

| Groups | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- |
| K-means | 0.716 | **0.775** | 0.667 | 0.563 | 0.651 |
| Ward | 0.335 | 0.394 | 0.351 | 0.388 | 0.437 |

K-means with 3 groups comes close. We also tried three seeds and a second way of comparing, on all flats instead of the drawn ones. With 3 groups that gave 0.764 to 0.798, so never 0.8.

## The most stable groups

Monthly pattern, 1 is the flat's own average. Every flat counts the same. K-means with 3 groups, not stable:

| | Flats | Summer share | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 763 (64%) | 25.7% | 0.66 | 0.84 | 0.87 | 0.88 | 1.00 | 0.98 | 1.02 | 1.05 | 1.30 | 1.33 | 1.03 | 1.02 |
| 2 | 240 (20%) | 28.0% | 0.34 | 1.30 | 1.47 | 2.00 | 1.85 | 1.38 | 1.15 | 0.81 | 0.63 | 0.42 | 0.25 | 0.45 |
| 3 | 183 (15%) | 54.0% | 0.42 | 0.43 | 0.54 | 0.42 | 0.76 | 2.05 | 2.41 | 1.96 | 1.31 | 0.79 | 0.42 | 0.44 |

Tuning flats of Tirana in groups 1, 2 and 3: whole city 60, 20, 19. Centre 39, 11, 12. Middle 15, 6, 5. Edge 6, 3, 2.

## Doubt 1: does the verdict depend on the 10% limit?

**Yes, the stability does.** With flats booked at least 20% of the year, K-means with 2 groups reaches 0.874, so it is stable. It also passed at 15%, 25%, 30% and 40% (0.81 to 0.87, worked out once). So "nothing is stable" alone would be a weak reason.

But stable only means that the same flats fall together when we draw them again. In the second group bookings fade out after September. 34% of its flats have no booking in at least the last two months of the Kaggle year (February 2025 to January 2026), against 2% in the first. We cannot tell a closed or blocked flat from a quiet season. Without the flats that are empty for two months at the start or the end, stability falls to 0.70.

## Doubt 2: does a flat keep its rhythm?

**No.** Some flats also have the year to November 2026 in the city files. December and January are in both years, which makes this check look a little better than it is.

| | 3 groups, all flats | 2 groups, busier flats |
| --- | --- | --- |
| Flats with both years | 180 | 162 |
| In the same group again | 57.8% | 66.0% |
| The same by chance | 53.2% | 64.4% |
| Adjusted Rand index | 0.09 | 0.02 |
| Error of next year's summer share, from the flat's own last year | 11.8 points | 10.7 points |
| The same, from the average of its city | **10.2 points** | **9.1 points** |

So the average of the city says more about a flat's next summer than the flat's own last summer. This fits task 47, where a model for each flat did not beat the average month.

## The rule: the share of nights in June to August

All 123 tuning flats, counted by their nights, as in the pattern of the year chart. So both show the same summer. An even year would have 25.2%.

| | Flats | H3 cells | Nights in June to August | 95% interval |
| --- | --- | --- | --- | --- |
| Tirana | 123 | 10 | 31.7% | 28.9 to 36.0 |
| Centre | 77 | 4 | 31.8% | 29.4 to 37.6 |
| Middle | 32 | 6 | 34.1% | 32.2 to 37.6 |
| Edge | 14 | 6 | 25.9% | 21.7 to 44.1 |

The intervals of the zones overlap, so we cannot say that they differ.

## For tasks 52 and 53

- **Task 52:** there is no rhythm group to name.
- **Task 53:** one sentence for all of Tirana, the same in every zone, labelled Real listings. For example: "In our Tirana flats, about 32% of the booked nights are in June to August (29% to 36%). In an even year it would be 25%."
- Do not tell a user that their flat has a summer or winter rhythm.

## What failed

- The first version divided flats into two groups at the 25.2% of an even year. 68% of flats stayed on their side the next year. Saying "more than 25.2%" for every flat would have been right for 71%. So these groups were removed.
- It also suggested "about 30%" for task 53. That was the middle flat of those above 10%. It did not match the year chart, which has 31.7%.

## Other files that had to change

- `docs/runbook.md`: `ml.clusters` comes after `ml.season`.
- `docs/decisions.md`: one row for this task.
