# Task 31: work out the upgrades (28 December 2026)

`upgrades()` in `ml/reasons.py` says what each missing amenity would change in the price per night and in the yearly income. Nothing is saved or printed. The app will call it.

**In one sentence:** dishwasher, gym, fireplace and elevator bring the most, but some gains are odd, and none of them proves that buying the item pays.

## How it works, to explain aloud

1. We copy the flat once for each amenity it lacks and switch on that one amenity.
2. We predict price and nights of every copy again, with the same models.
3. The gain is the new prediction minus the old one, in euros. Income is price x nights x 365.

An amenity the flat has is never in the list. If nobody knows whether the flat has it, it is not in the list either. This does not happen in the tuning half.

The nights model is handed in from outside, because task 39 has not chosen it yet.

## Result on the tuning half

Every missing amenity of the 123 flats, with the baseline for nights (used for now). The middle flat of those that lack it, in euros:

| Amenity | Flats without it | Price per night (lowest to highest) | Income per year |
| --- | --- | --- | --- |
| Dishwasher | 93 | 6.84 (-0.29 to 11.61) | 878 |
| Gym | 113 | 5.11 (-1.55 to 10.60) | 616 |
| Indoor fireplace | 114 | 3.39 (-0.80 to 12.35) | 407 |
| Elevator | 73 | 3.11 (0.21 to 5.17) | 407 |
| Dryer | 78 | 2.51 (0.79 to 16.17) | 271 |
| Crib | 96 | 2.10 (-1.13 to 5.22) | 251 |
| Pool | 122 | 1.56 (-3.54 to 28.12) | 184 |
| Microwave | 66 | -0.71 (-5.65 to 3.75) | -73 |
| Free street parking | 68 | -3.80 (-12.88 to -1.62) | -444 |

## What we learned

- **31% of all gains are below zero.** Free street parking lowers the price of every flat that lacks it. We saw the same in task 30. The model learned it in other cities, and we did not look for the cause. The screen of task 46 shows only positive gains.
- **With the baseline for nights, an upgrade earns more only through the price.** That rule looks only at bedrooms and distance zone.
- **The choice of nights in task 39 changes the list.** With only the level of Tirana corrected, amenities also move the nights. The gym then brings 1,688 euros a year instead of 616, the hair dryer 951 instead of 139 (only 4 flats lack one), and the microwave 410 instead of -73.
- **The gains do not add up.** Each amenity is switched on alone. All missing ones together raise the price of the middle flat by 26.17 euros, the single gains add up to 20.00.
- **The amenity effects come from the other cities.** The correction for Tirana sees only the result of step 1, the distance and the rent level. So we have not checked in Tirana that a dishwasher brings more.

## Checks

- Tests: an amenity the flat has never appears, every missing one appears once, the names fit the contract, and a gain equals predicting the changed flat by hand. Both tests run with three kinds of step 1 model. They fail if the list is not filtered or if the nights are not predicted again.
- The table and the other numbers above were worked out once for this note and are not saved.
- The test half was not opened.

## Good to know for later tasks

- **Task 41:** hand in the nights model as a function from flats to shares. The flats already have the price column of step 1. The cleaning fee must be in dollars, the gains come back in euros. It takes about 0.02 s per flat with the baseline for nights, 0.05 s with only the level corrected.
- **Task 46:** an owner cannot buy some of the amenities, such as an elevator, a gym or a pool. Others are rules and not things, such as "pets allowed". Decide whether the list should show them.
