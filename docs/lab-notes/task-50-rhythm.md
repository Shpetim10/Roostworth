# Task 50: group flats by rhythm (31 December 2026)

`python -m ml.clusters` compares the groups and saves them under `rhythm` in `models/validation.json` (12 seconds). The groups have numbers, no names.

**In one sentence:** no grouping is stable, so the simple rule of the plan applies: the share of a flat's nights in June to August.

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

## The groups

Monthly pattern, 1 is the flat's own average. Every flat counts the same.

| | Flats | Summer share | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Rule 1:** at most 25.2% in summer | 402 (34%) | 17.3% | 0.70 | 1.09 | 1.20 | 1.27 | 1.25 | 0.76 | 0.66 | 0.64 | 1.19 | 1.20 | 0.98 | 1.07 |
| **Rule 2:** more than 25.2% | 784 (66%) | 37.3% | 0.49 | 0.76 | 0.81 | 0.91 | 1.08 | 1.47 | 1.56 | 1.40 | 1.15 | 0.98 | 0.68 | 0.69 |
| K-means 1, not stable | 763 (64%) | 25.7% | 0.66 | 0.84 | 0.87 | 0.88 | 1.00 | 0.98 | 1.02 | 1.05 | 1.30 | 1.33 | 1.03 | 1.02 |
| K-means 2, not stable | 240 (20%) | 28.0% | 0.34 | 1.30 | 1.47 | 2.00 | 1.85 | 1.38 | 1.15 | 0.81 | 0.63 | 0.42 | 0.25 | 0.45 |
| K-means 3, not stable | 183 (15%) | 54.0% | 0.42 | 0.43 | 0.54 | 0.42 | 0.76 | 2.05 | 2.41 | 1.96 | 1.31 | 0.79 | 0.42 | 0.44 |

25.2% is what June to August would hold if every day of the year were alike (92 of 365). So the cut is not a number we picked.

## Tirana, tuning half

| Flats | Rule 1 | Rule 2 | K-means 1 | K-means 2 | K-means 3 | Median summer share |
| --- | --- | --- | --- | --- | --- | --- |
| Whole city, 99 | 27 | 72 | 60 | 20 | 19 | 30.0% |
| Centre, 62 | 15 | 47 | 39 | 11 | 12 | 30.3% |
| Middle, 26 | 7 | 19 | 15 | 6 | 5 | 29.8% |
| Edge, 11 | 5 | 6 | 6 | 3 | 2 | 28.2% |

The zones hardly differ, and the edge has only 11 flats.

## Two reasons not to trust the K-means groups

The numbers in this part were worked out once and are not saved.

- **Many flats just started or stopped.** The Kaggle year runs from February 2025 to January 2026. In K-means group 2, 39% of the flats have no booking in at least the last two months of it, against 3% in group 1. In group 3, 56% are empty for at least two months at the start or the end. We cannot tell a new, closed or blocked flat from a quiet season.
- **A flat does not keep its group.** For 180 of the flats we also have the year to November 2026 (December and January are in both). 58% are in the same K-means group, where chance gives 53% (adjusted Rand index 0.09).

**The rule has the same weakness.** 68% of the flats stay on the same side, where chance gives 61%. The summer share of one year hardly says anything about the next (correlation 0.17). And 38% of the flats lie within 5 points of the cut. So the rule describes many flats in one year. It does not predict the rhythm of one flat.

## Recommendation for task 52

- **Two groups, by the rule.** More groups would need cuts that we pick ourselves.
- Do not tell a user that their flat belongs to one of them.
- **Task 53:** the sentence about the distance zone can be the same for all three zones, such as "Flats in Tirana get about 30% of their nights in June to August. An even year would be 25%." This fits task 47, where every flat gets the same pattern.

## Other files that had to change

- `docs/runbook.md`: `ml.clusters` comes after `ml.season`.
