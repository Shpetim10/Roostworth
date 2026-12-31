# Task 51: group flats by market (31 December 2026)

`python -m ml.clusters` now also compares groups by market and saves them under `market` in `models/validation.json`. With the rhythms it takes about 4 minutes. The groups have numbers, no names.

**In one sentence:** K-means with 3 groups is stable and says more than the number of bedrooms, so we recommend it for task 52.

## How it works, to explain aloud

1. Input: 1,499 flats, 123 from the tuning half of Tirana and 1,376 from six similar cities.
2. Five things known for a new flat: price relative to its city, bedrooms, guests, how many of our 30 amenities it has, and its distance to the centre relative to its city. All count the same.
3. K-means and a Gaussian mixture make 3 to 6 groups.
4. The stability check is that of task 50: draw the flats again, make the groups again, compare. 0.8 or more is stable.
5. We also compare each result with a plain count of bedrooms (studio, 1, 2, 3 or more). 1 means that the groups are the same.

## Stability

| | Groups | Stability | Like the bedroom count | Smallest group |
| --- | --- | --- | --- | --- |
| **K-means** | **3** | **0.835** | **0.24** | **339** |
| K-means | 4 | 0.786 | 0.17 | 289 |
| K-means | 5 | 0.566 | 0.15 | 227 |
| K-means | 6 | 0.570 | 0.18 | 70 |
| Gaussian mixture | 3 | 0.430 | 0.16 | 240 |
| Gaussian mixture | 4 | 0.815 | 1.00 | 85 |
| Gaussian mixture | 5 | 0.958 | 1.00 | 18 |
| Gaussian mixture | 6 | 0.712 | 0.65 | 5 |

**The mixture with 5 groups looks best and is not.** Bedrooms are whole numbers, so a mixture can put every flat with exactly 1 bedroom in one group. With 4 and 5 groups it only counts bedrooms. That is always stable, but it says nothing new.

## The recommended groups

The typical Tirana flat is the middle one of the tuning half. Prices are real prices per booked night, in euros, without cleaning fee.

| | 1 | 2 | 3 |
| --- | --- | --- | --- |
| Flats | 613 (41%) | 547 (36%) | 339 (23%) |
| Of them in Tirana | 46 | 47 | 30 |
| Price in Tirana | 38 | 48 | 80 |
| Middle half of the prices | 34 to 45 | 40 to 54 | 67 to 110 |
| Bedrooms | 1 | 1 | 2 |
| Guests | 2 | 3 | 5 |
| Amenities, of 30 | 12 | 17 | 15.5 |
| Distance to the centre, km | 0.89 | 0.90 | 0.91 |
| Length of a stay in Tirana, nights | 4.2 (10 flats) | 4.8 (15 flats) | 3.4 (6 flats) |
| Length of a stay, all cities | 5.0 (118 flats) | 5.4 (81 flats) | 3.6 (66 flats) |

What sets them apart, in standard deviations from the average of all flats:

| | Price | Bedrooms | Guests | Amenities | Distance |
| --- | --- | --- | --- | --- | --- |
| 1 | -0.59 | -0.58 | -0.77 | -0.70 | -0.22 |
| 2 | -0.11 | -0.12 | 0.14 | 0.63 | 0.44 |
| 3 | 1.24 | 1.24 | 1.15 | 0.26 | -0.31 |

- **Group 1:** small, cheap and with few amenities.
- **Group 2:** also mostly one bedroom, but with more guests and many amenities, at the usual price.
- **Group 3:** large and dear, with shorter stays.

## If you prefer the bedroom count

| | Studio | 1 | 2 | 3 or more |
| --- | --- | --- | --- | --- |
| Flats | 166 | 876 | 372 | 85 |
| Of them in Tirana | 2 | 81 | 33 | 7 |
| Price in Tirana | 36 | 43 | 64 | 126 |

It is simpler, but two thirds of our Tirana flats would be in one group, and only 2 are studios. It also ignores price, amenities and distance.

## For task 52: careful with the names

- **Do not use the distance.** In Tirana all three groups are about 0.9 km from the centre. "Central", as in our made-up example answer, would be wrong.
- **"Short stays" fits group 3 only,** compared with the other two. Its middle stay is 3.6 nights (95% interval 3.2 to 4.1). Groups 1 and 2 do not differ: 5.0 (4.4 to 5.8) and 5.4 (4.6 to 6.3).

## For task 53

- With our predicted price instead of the real one, 88.6% of the tuning flats stay in their group. By chance it would be 34.7%. So the groups work for a new flat.
- Show the typical stay of all cities, not of Tirana. In Tirana one group has only 6 flats with a known stay.
- `fit_scale()` and the averages of the groups are all that is needed to place a new flat.

## What is uncertain

The numbers in this part were worked out once and are not saved.

- **The groups are cuts through one cloud, not separate islands.** If the inputs are prepared in another way, for example prices without logarithm, other groups come out. The logarithms were chosen before the stability was known: twice as much should count the same everywhere.
- **50 resamples are too few here.** With 50, in different draws, 3 groups gave 0.800 to 0.883 and 4 groups 0.756 to 0.804. So chance could have chosen 4. We use 400.
- **Leaving out one city** changes little for most: 0.91 to 0.97 agreement, but 0.79 without Sofia and 0.74 without Belgrade.

## Good to know

- The Kaggle file has no length of stay. It comes from the city files, for 31 tuning flats and 234 flats in Belgrade, Novi Sad, Skopje and Sofia. It covers the year to November 2026, but most prices the year to January 2026. Bucharest and Thessaloniki have none.
- 8 flats have unknown bedrooms and 3 unknown guests. They count as the middle flat.
