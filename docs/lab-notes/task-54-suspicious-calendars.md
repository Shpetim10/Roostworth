# Task 54: suspicious calendars (1 January 2027)

A night the owner blocked can look like a booked night. `ml/suspicious.py` looks for flats where that is likely: a calendar that is almost full, with almost no reviews. **The rule of the plan flags 0 of our 123 tuning flats, and 0 of the 68,183 flats in the other cities.**

## How it works, to explain aloud

1. A flat is flagged if it has 2 reviews or fewer, and is booked at least 85% of the year or full in 10 or more months. A month is full if every night is booked.
2. An Isolation Forest is the second opinion. It looks for unusual flats by nights, full months and reviews, and flags as many as the rule does.
3. Price and nights are scored again without the flagged flats, in the same way as in tasks 37 to 39: every flat is predicted by models that have not seen its hexagon.

## Result

| | Tuning half | Other cities |
| --- | --- | --- |
| Flats | 123 | 68,183 |
| Booked at least 85% of the year | 3 | 981 |
| Full in 10 or more months | 0 | 8 |
| 2 reviews or fewer | 1 | 1,659 |
| **Flagged** | **0** | **0** |
| Number of reviews unknown | 0 | 59 |

| Error, tuning half | All flats | Without flagged flats |
| --- | --- | --- |
| Price | 14.69 euros, 21.2% | the same |
| Nights | 18.9 percentage points | the same |

With nothing flagged, both scores are the same flats twice. The second opinion has nothing to agree or disagree with, so its agreement is saved as empty and not as 100%.

## Why nothing is found

- **The fullest flats have many reviews.** The three tuning flats above 85% are booked 92%, 90% and 89% of the year, with 582, 436 and 333 reviews. That looks like guests.
- **The flats with few reviews are mostly empty.** The only tuning flat with 2 reviews or fewer is booked 3% of the year. In the other cities the fullest such flat reaches 35%.
- **It is not close.** With months that are 90% full in place of 100%, still nothing. Even "half the year and 5 reviews or fewer" finds 0 tuning flats, and 6 elsewhere.
- **Blocked days were handled earlier.** AirROI counts them separately, and task 8 already dropped the flats with more than 180 of them, 14 in Tirana.

## Choices

- **The rule was not loosened.** It was set before we saw what it finds. A looser one would be chosen after seeing the data. It would mostly pick flats that are booked well, and leaving those out makes the nights look easier to predict than they are.
- **The Kaggle file does have review counts,** for 94,742 of its 95,329 rows. So every source could be used. A flat whose reviews are unknown is counted, but never flagged.
- **Reviews are read here and nowhere else in the models.** They stay forbidden as an input. A test changes all review counts and checks that both scores stay the same.
- **If flats are ever flagged in the other cities,** step 1 still learns from them. Only the tuning flats are left out of the second score.

## What this does not prove

Few flagged flats does not mean that no night was blocked. An owner who blocks some weeks of a flat with many reviews is not found by this rule. We can only say that no flat looks blocked for most of the year.

## Checks

- The errors are the ones already saved for the versions in the app: 14.69 euros and 21.25% in `price_tirana`, 18.9 points in `nights_tirana`. Here percent has one decimal.
- Made-up flats test what the real data cannot: the limits of the rule, the same number from the forest, the second score without flagged flats, and the list of at most 20.
- The code was broken on purpose in four places. A test failed each time.
- The test half was not opened. No flat was removed from the data.

## Good to know for later tasks

- **Task 55 falls away.** `downloads/check_suspicious.csv` has only its header, so there are no flats to look at.
- **Task 62:** the figures for `suspicious_calendars` are in `models/validation.json` under `suspicious`, `scores`. The contract wants the percent as a share.
- **Task 65:** show it as "0 of 123 flagged". Two equal errors without that sentence look like a mistake.

## Other files that had to change

- `ml/contract.py`: writing an Airbnb address, and checking whether a person has started to fill in a list, are now two small functions. Both lists in `downloads/` use them. `check_20.csv` is written as before.
- `docs/runbook.md`: `ml.suspicious` is in the list of commands.
