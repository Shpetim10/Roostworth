# What the numbers mean (task 7, 25 December 2026)

We checked `data/raw/listings.parquet` and `data/raw/calendar.parquet`. No data or model code was changed. This file recommends, you decide in task 8.

## Short answers

1. **Currency.** Dollars are the base in both sources. The native columns are the dollars times one rate per currency and month. Kaggle stopped updating that rate in June 2025, so do not use its native columns.
2. **Rate.** Average rate x nights does not equal revenue, because the average includes nights nobody booked. Calendar revenue divided by booked nights is the best price. `ttm_revenue` also contains cleaning fees.
3. **Nights.** `ttm_occupancy` is booked days / 365. Blocked days count as empty. `ttm_adjusted_occupancy` leaves them out, but in Kaggle it is wrongly 0 for every flat without blocked days.
4. **Two periods.** Tirana prices are about 12% higher in the city file than in Kaggle, in dollars. About 4 points of that is a difference between the sources, not a price rise. Nights show no clear change.
5. **Our sample is not better than the market.** Price and nights are slightly below it. But every flat we have was booked for at least 10 nights.

## How to read the numbers

- "Kaggle" covers February 2025 to January 2026. "City files" cover December 2025 to November 2026.
- Flats are counted by `flat_id`. Yearly checks use flats with 12 calendar months in that source.
- Square brackets are 95% intervals, from drawing the flats again 5,000 times (seed 42).
- "Fits" means within rounding or within 1%, as stated. No value was filled in and no outlier removed. Flats left out are named.
- 504 broken Kaggle records have no currency, price or nights, so no check can use them.

---

## 1. Currency

**Check.** Divide native by plain for every flat, month and money column. Then see in which currency prices stay still when the exchange rate jumps.

**Flats.** 94,795 with a currency (311 in Tirana), 1,115,127 flat-months.

**One rate per month: yes, in both sources.** Every flat-month fits one rate per source, currency and month within rounding, for `revenue`, `rate_avg` and `booked_rate_avg`. Flats that do not fit: 0.

**One rate per year: only roughly.** The yearly `ttm_` columns mix 12 monthly rates, so the ratio depends on when a flat was booked.

| `ttm_revenue_native` / `ttm_revenue` | Flats | Median | Average | More than 1% off the median |
| --- | --- | --- | --- | --- |
| Albania, Kaggle | 977 | 87.00 | 87.57 | 281 |
| Tirana, city file | 100 | 81.71 | 81.74 | 10 |

**The Kaggle rate is frozen.** From June 2025 to January 2026 it never changes, in any currency. The city files change every month and follow the European Central Bank (ECB) rate at the start of the month.

| Euros per dollar | Feb 25 | Apr 25 | May 25 | Jun 25 | Dec 25 | Jan 26 | Nov 26 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Kaggle | 0.965 | 0.926 | 0.885 | 0.881 | 0.881 | 0.881 | |
| City file (Sofia) | | | | | 0.862 | 0.851 | 0.892 |
| ECB, first day of the month with a rate | 0.973 | 0.927 | 0.882 | 0.876 | 0.859 | 0.853 | 0.892 |

**Dollars are the base.** In May 2025 the rate moved by 4.4% for the euro and 6.2% for the Swiss franc. Among Kaggle flats of 40 dollars or more (cheaper ones round too coarsely), the most common price change that month was close to zero in dollars (+0.5% for both), but -3.7% in euros and -6.6% in francs. If local prices were the base, it would be the other way round. AirROI's [Tirana page](https://www.airroi.com/airbnb-data/albania/central-albania/tirana) also says its lek figures are converted from dollars.

**Units.** Plain calendar columns are US dollars. `native_` columns are the listing's `currency`: lek in Tirana. `cleaning_fee` is also US dollars (see question 2). Bulgaria is in lev in Kaggle and in euros in the Sofia file, so its native columns cannot be compared.

**How sure.** Very sure about the monthly rates and the freeze. Fairly sure that dollars are the base. **Not answerable from the data:** which rate AirROI used to turn a host's own price into dollars.

**Recommendation.** Use only the dollar columns and convert to euros once, with one documented rate. Never use the native columns.

---

## 2. Rate

**Check.** Compare rate x booked nights with revenue, per year and per month. Then look for the cause of each gap.

**Flats.** 89,736 with 12 months (308 in Tirana). Monthly checks: 721,571 booked months of 95,270 flats.

| Yearly check, 1 = equal | Tirana, city file (97) | Tirana, Kaggle (298) | Other four city files (386) | Kaggle without Tirana (89,308) |
| --- | --- | --- | --- | --- |
| `ttm_avg_rate` x nights / `ttm_revenue`: median | 0.945 | 0.967 | 0.961 | 0.942 |
| Same: average | 0.950 | 0.968 | 0.957 | 0.940 |
| Same: flats more than 1% off | 84 | 262 | 328 | 80,008 |
| `ttm_avg_rate` / (calendar revenue / nights): median | 0.986 | 0.992 | 0.991 | 0.985 |
| Same: flats more than 1% off | 72 | 219 | 277 | 71,124 |

**The average includes nights nobody booked.**
- All 399,492 months without a booking still have a `rate_avg`, but no `booked_rate_avg`.
- `ttm_avg_rate` equals the average of `rate_avg` over all days, within 1%, for every flat. The empty months are therefore in it.

**`booked_rate_avg` is the price of booked nights.** Times `reserved_days` it equals calendar `revenue` in every booked month, within rounding.

**`ttm_revenue` includes cleaning fees.** This answers the first question for AirROI in the lab note of task 5.
- The calendar sum is never above `ttm_revenue`.
- All 34,046 rows with a cleaning fee of 0 match exactly.
- For the others, the gap is a whole number of cleaning fees. Of the flats with fees large enough to test (over 65 dollars), all 20,025 fit.
- AirROI's Tirana page also adds guests' cleaning fees to its revenue.

The fees add 2.4% to calendar revenue in the median Tirana flat of the city file (average 3.4%, highest 17.7%), and 1.6% in Kaggle (average 3.0%).

**How sure.** Very sure. **Not answerable from the data:** whether the booked price is before or after discounts, Airbnb's service fee and taxes.

**Recommendation.** Keep the decision of 25 December: calendar `revenue` of 12 months / `reserved_days`. It is closest to what a guest paid per night, without the cleaning fee. The app should say "without cleaning fee".

---

## 3. Nights

**Check.** Rebuild both occupancy columns from the day counts, and compare the calendar with the yearly figures.

**Flats.** 94,962 (311 in Tirana), as 95,325 rows.

| Rule | Rows that do not fit |
| --- | --- |
| `ttm_occupancy` = booked / 365 | 3 (Kaggle rows covering 339 to 347 days; they fit their own total) |
| Booked + `ttm_available_days` = `ttm_total_days` | 0 |
| City files: `ttm_adjusted_occupancy` = booked / (365 - blocked) | 0 of 500 |
| Kaggle, some days blocked: the same formula | 1 of 65,158 |
| Kaggle, no days blocked: the same formula | **29,667 of 29,667. The column is 0** |

**Blocked days** are part of `ttm_available_days`, so they count as empty and lower `ttm_occupancy`. The calendar has no column for them: `vacant_days` includes them.

**The Kaggle zeros are an error.** 104 of 299 Tirana flats have no blocked days and show 0, one of them with 337 booked nights. With the column as it is, the Tirana average is 24.6%. Worked out correctly it is 37.1%.

**Calendar and year agree.** For all 90,089 rows with 12 months, booked days and vacant days add up exactly. With fewer months they often do not: one Tirana flat has 3 booked nights in its 4 calendar months and 191 in the year. The 12-month filter of task 9 removes these.

**Effect of a limit on blocked days.** Tirana is entire homes with 12 months, one row per flat, Kaggle first (271 flats).

| Limit | Tirana flats left | Average share of nights | Kaggle without Tirana, entire homes left |
| --- | --- | --- | --- |
| 90 days | 228 | 35.8% | 73% |
| 120 days | 245 | 35.1% | 81% |
| **180 days** | **257** | **34.4%** | **92%** |
| 270 days | 267 | 33.7% | 99% |
| none | 271 | 33.3% | 100% |

Tirana flats blocked for 91 to 180 days are booked 22% of the year in the median (29 flats). Above 180 days it is 10% (14 flats).

**How sure.** Very sure about the formulas. The limit is a judgement.

**Recommendation.** Keep booked days / all days. Limit: 180 blocked days, a simple rule (open at least half the year) that costs 14 Tirana flats. Alternative: 90 days, which is closer to a flat that is always open but costs 43. If adjusted occupancy is ever needed, calculate it and do not read the Kaggle column.

---

## 4. Two periods

### 4a. The same flat in the same month

**Check.** Compare December 2025 and January 2026 for flats in both sources.

**Flats.** 361: 88 Tirana, 61 Belgrade, 74 Novi Sad, 45 Sofia, 93 Skopje. One Belgrade flat and two in Novi Sad lack these months.

| | Tirana, Dec | Tirana, Jan | Other four, Dec | Other four, Jan |
| --- | --- | --- | --- | --- |
| Flats | 88 | 88 | 273 | 273 |
| Same number of booked nights | 81 | 69 | 233 | 223 |
| More nights in the city file / in Kaggle | 6 / 1 | 12 / 7 | 33 / 7 | 43 / 7 |
| Average nights, city file / Kaggle | 7.4 / 6.8 | 6.3 / 5.0 | 9.1 / 8.2 | 8.3 / 6.1 |
| `rate_avg` in dollars, city file / Kaggle: median | 1.029 [1.018, 1.046] | 1.037 [1.023, 1.050] | 1.036 [1.029, 1.046] | 1.037 [1.031, 1.049] |
| Same: average | 1.036 | 1.041 | 1.051 | 1.052 |
| Flats more than 1% / 5% off | 76 / 37 | 78 / 38 | 231 / 121 | 236 / 125 |

**Two differences, two causes.**
- **Nights: January was incomplete in Kaggle.** The city files have more nights, and the gap grows towards Kaggle's last month. In Tirana, Kaggle misses about 1.9 nights per flat over both months, 0.5 points of a year.
- **Price: the sources measure differently.** The city files are about 3% to 4% higher in dollars. The gap hardly changes from December to January, and it exists where the nights are the same. It mostly belongs to the flat: one with a high gap in December has one in January (rank correlation 0.89).

If the native columns are turned into euros, the median gap falls to between 0% and 1%. This does not prove that the sources agree, because Kaggle's rate is the frozen one.

**How sure.** Very sure that the sources differ. Fairly sure about the incomplete January. **Not answerable from the data:** why the prices differ, and whether November 2026 is incomplete in the city files.

### 4b. The same months one year apart

**Check.** February to November 2025 (Kaggle) against 2026 (city files), per flat. Price is revenue / booked nights.

**Flats.** 354 with all ten months in both: 87 Tirana, 267 others. Prices need bookings in both years: 85 and 261. Of the numbers in the task, Novi Sad has 75 flats and not 76, because one Kaggle record is broken.

| | Flats (nights / price) | Price in dollars: median | Average | Nights out of 304: median change |
| --- | --- | --- | --- | --- |
| **Tirana** | 87 / 85 | **+12.9% [+11.6, +16.4]** | +14.5% | +2 [-6, +9] |
| **Other four** | 267 / 261 | **+9.4% [+7.7, +11.4]** | +10.8% | -2 [-7, +5] |
| Belgrade | 59 / 58 | +9.3% [+6.8, +14.4] | +12.5% | 0 [-14, +20] |
| Novi Sad | 72 / 72 | +5.7% [+1.1, +9.9] | +5.0% | +5 [-7, +16] |
| Sofia | 44 / 43 | +14.2% [+9.0, +19.1] | +18.4% | +1 [-14, +28] |
| Skopje | 92 / 88 | +10.0% [+7.0, +13.0] | +10.7% | -5 [-16, +4] |

- **Price.** These figures include the source gap of 4a. Without it, flat by flat, the rise is about +9.9% [+7.1, +13.5] in Tirana and +6.8% [+3.0, +8.2] in the other four.
- **Nights.** No clear change. The average moved by -3.0 points [-7.4, +0.9] in Tirana (40.2% to 37.1%) and by -0.8 [-3.0, +1.3] in the others.
- **Single flats vary a lot.** 26 of 85 Tirana flats changed by more than 20%.

**How sure.** Sure that Tirana prices rose. Less sure by how much, because the split between price rise and source gap is an estimate. These flats were on Airbnb in both years, so they say nothing about flats that closed.

### 4c. One factor for older Tirana prices

**Check.** Compare whole years, because task 9 will scale a whole-year price: city file (December 2025 to November 2026) / Kaggle (February 2025 to January 2026).

**Flats.** 87 Tirana flats with 12 months in both.

| Factor, dollars to dollars | Flats | Median | Average | More than 10% / 20% off the median |
| --- | --- | --- | --- | --- |
| **Tirana** | 87 | **1.12 [1.10, 1.14]** | 1.13 | 30 / 6 |
| Tirana, entire homes | 78 | 1.12 [1.09, 1.13] | 1.13 | 25 / 5 |
| Other four cities | 267 | 1.08 [1.07, 1.11] | 1.10 | 88 / 33 |

- **What it does.** It brings a Kaggle price to the level of the city file. That is a yearly average ending in November 2026, not the price of November. It corrects the price rise and the source gap together.
- **Does it help?** Yes. Without it, Kaggle prices are 10.9% too low in the median. With a factor learned from the other 86 flats, this error is about 0. The typical error of a single flat falls from 10.9% to 6.8%.
- **Neighbours.** Drawing whole H3 cells (15) instead of flats gives nearly the same interval, [1.11, 1.14].

**Is it too uncertain?** No. It is good for the price level of the city, not for saying how one flat's price changed.

**Recommendation.** Multiply Kaggle's Tirana prices in dollars by 1.12 and leave nights unchanged. Leave city-file prices as they are. The factor belongs to dollars: with prices converted through the native rates it would be 1.09, and mixing the two gives an error of 3%.

---

## 5. Is our sample too good?

**The 40% in `market_report.json` is not our share of nights.** AirROI's Tirana page calls it "share of open nights booked", so blocked days are left out. It must be compared with adjusted occupancy, not with booked / 365.

**Check.** Compare the Tirana city file with the market: same provider, same 12 months, all types of home. The page counts 92.9% entire homes, our file has 90 of 100. Lek figures are converted at AirROI's own 81.7 lek per dollar, which turns its 5,498 lek into the 67.29 dollars in our file.

**Flats.** 100. One has no booked night in its calendar and is missing from the price row.

| | Our 100 flats | Our 90 entire homes | Market (3,515) |
| --- | --- | --- | --- |
| Average rate (`ttm_avg_rate`): average | $59.78 [54.4, 66.0] | $61.70 [56.1, 67.9] | $67.29 |
| Average rate: median | $50.35 [46.0, 56.1] | $51.85 [47.9, 60.3] | $53.31 |
| Price per booked night: average | $61.17 [55.5, 67.3] | $63.20 [57.2, 69.8] | $67.29 |
| Share of open nights: average | 38.4% [33.5, 43.2] | 39.4% [34.5, 44.6] | 40.0% |
| Share of open nights: median | 41.3% [29.0, 48.9] | 41.9% [30.7, 50.1] | about 43% |
| Share of open nights: best quarter starts at | 57.9% [52.0, 63.8] | 59.1% [53.3, 66.0] | 66% |
| Revenue per year with cleaning fees: average | $7,566 [6,153, 9,139] | $8,146 [6,612, 9,925] | $7,258 |
| *Not comparable: share of all days, average* | *32.8%* | *34.6%* | *not published* |

- **Not better.** Price and nights are a little below the market. Most intervals include the market value. Two do not, and in both our sample is lower: the average rate and the start of the best quarter for nights. Yearly revenue is 4% above it, well within chance.
- **Kaggle agrees.** Its 299 Tirana flats have an average rate of $57.52, or $64.4 with the factor, and 37.1% of open nights. Its period is older, so this is only a rough check.
- **One real bias.** No flat in any source has fewer than 10 booked nights in the year. The smallest value is exactly 10 in every group, which looks like a rule of AirROI. A flat that hardly gets booked is missing from our data, and we cannot measure how many there are.

**How sure.** Sure that the sample is not clearly better. With 100 flats we would miss a difference of less than about 10% in price or 5 points in nights. **Not answerable from the data:** how AirROI chose the 100 flats, whether the market figure also leaves out flats under 10 nights, and the market's figures for entire homes alone.

**Recommendation.** Do not correct the sample. State the 10-night rule in the app. In task 8, note in `market_report.json` that `nights_share` means open nights.

---

## Keeping the test fair

The test half is chosen in task 14. These numbers already used all Tirana flats:

| Number | Effect on the model | How to keep the test fair |
| --- | --- | --- |
| Factor 1.12 (4c) | Sets the price level | Calculate it again from the tuning half only and use that for both halves. In 4,000 random halves by H3 cell it was between 1.11 and 1.14, so little is lost |
| "No factor for nights" (4b) | Sets the level of nights | The other four cities show the same. Check again on the tuning half |
| Limit of 180 blocked days (3) | Decides which flats count | Decide by the simple rule "open at least half the year", not by the Tirana results. Do not change it after the split |
| Tirana prices and nights in this file | None if not used | Do not copy them into code. Typical values come from the tuning half |

The choice of rate column, nights column and exchange rate does not depend on Tirana: the same rules hold in the other cities.

**The order in the plan needs a change.** Task 9 applies the factor, but the halves exist only after task 14. Suggested: task 9 saves the price without the factor, and task 14 calculates the factor from the tuning half and applies it to both. The split itself never looks at prices, so nothing else changes.

The factor is the same for every Kaggle flat, and Kaggle supplies nearly all Tirana rows. It therefore moves errors in euros, but hardly changes errors in percent.

---

## DECISIONS FOR TASK 8

| | Recommendation | Main alternative |
| --- | --- | --- |
| **1. Rate column** | Calendar `revenue` of 12 months / `reserved_days`, in US dollars, without cleaning fee (as decided on 25 December) | `ttm_revenue` / `ttm_reserved_days`, which includes cleaning fees: about 2% higher in the median Tirana flat, 3% on average |
| **2. Nights column** | `reserved_days` / all days, for flats with at most 180 blocked days | Booked / (365 - blocked), calculated by us: the share while the flat is open. Never the Kaggle column. Or a limit of 90 days |
| **3. Dollar to euro** | **1.1538 dollars per euro**: average of the ECB daily rates, 1 December 2025 to 30 November 2026. It matches the period of the prices | The last rate of the period, 1.0894 (ECB, 30 November 2026). Every euro amount would be 5.9% higher |
| **4. Older Tirana prices** | Kaggle dollars x 1.12, calculated again from the tuning half. Nights unchanged | 1.08 from the other four cities, which uses no Tirana flat but leaves prices about 3% too low |
| **5. What the app says** | The sample is not better than the market, so: "Our flats are close to the Tirana average on AirROI. All of them were booked for at least 10 nights in the year. Flats with fewer bookings are not in our data, so a new flat can do worse." | Show the comparison on the Accuracy page: rate $60 against $67, open nights 38% against 40% |

Rate source: [ECB, US dollar against euro](https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?startPeriod=2025-12-01&endPeriod=2026-11-30&format=csvdata), 255 daily values, read on 25 December 2026. Market source: [AirROI, Tirana](https://www.airroi.com/airbnb-data/albania/central-albania/tirana), updated 30 November 2026, read on 25 December 2026.
