# Task 52: name the groups (31 December 2026)

We chose the 3 K-means groups of task 51. The names are in `docs/decisions.md`. The numbers here were worked out once and are not saved.

## Is each word true for its group?

Share of all 1,499 flats of the group, and of its tuning flats in Tirana:

| Group | Word | Means | All | Tirana |
| --- | --- | --- | --- | --- |
| 1 | Small | at most 1 bedroom | 96% | 93% |
| 1 | Few amenities | under 15 of our 30 | 83% | 80% |
| 1 | Lower price | below the usual price of the city | 76% | 83% |
| 2 | Small | at most 1 bedroom | 77% | 81% |
| 2 | Many amenities | 15 or more of our 30 | 81% | 87% |
| 2 | Usual price | 0.8 to 1.25 times the usual price | 63% | 64% |
| 3 | Large | 2 or more bedrooms | 92% | 93% |
| 3 | Higher price | the usual price or more | 96% | 100% |
| 3 | Shorter stays | middle stay of 3.6 nights, against 5.0 and 5.4 | | |

15 amenities is the middle flat, in all cities and in Tirana.

## For task 53

- A name describes the group, not each flat in it. 22% of group 2 have 2 or more bedrooms. So say "You compete in", never "Your flat is".
- The numbers of the groups come from the order of their prices, cheapest first (`by_price()` in `ml/clusters.py`). If the groups ever change, check the names again.
