# Project plan, step by step

85 small tasks, in order, from 24 December to the demo on 5 January 2027. 24 are for you, 61 are for Claude Code.

## How to use it

1. Save this file as `docs/plan.md` in the repository.
2. Work from top to bottom. Either of you takes the next open task. Two tasks can run at the same time when the tasks listed under "Needs" are done.
3. For a Claude task, open a **new** Claude Code session, choose the model shown, and paste this with the right number:

```text
Read "Rules for Claude" and task 4 in docs/plan.md. Carry out task 4 only.
```

4. Do the check under the task. The one who did not run the task reviews and merges it. Then tick it off.

**If the same test fails twice,** open a new session with Opus 5.6 and paste:

```text
Task 4 in docs/plan.md is stuck. Read the task and its notes in docs/lab-notes/. Find the cause before changing code, explain it to me, then make the smallest fix.
```

## Rules for Claude

1. Read `CLAUDE.md`, `docs/decisions.md` and the files the task names. Create a branch with a short name for the topic, such as `listings`, without the task number.
2. Build only what the task says. If another file must change, say why.
3. If the data or the code contradicts the task, stop and show the evidence. Do not guess.
4. Write tests with the code. Never weaken, skip or delete a test to make it pass.
5. Never print or commit host names, Airbnb addresses or keys. Never open the test set.
6. Write what you tried, what failed and what you learned in `docs/lab-notes/`, one short file per task.
7. Run all checks from `CLAUDE.md`. Commit on the branch. Do not push or merge.
8. End with a short report: what is done, the check results, what you are unsure about, and what a person must check.

## All tasks

**Thursday 24 December: data**

- [x] 1. Bring the repository up to date (You)
- [x] 2. Put the data in place (You)
- [x] 3. Write to AirROI (You)
- [x] 4. Load all listings (Sonnet 5.6)
- [x] 5. Load the calendars (Sonnet 5.6)
- [x] 6. Cut out the map of Tirana (Sonnet 5.6)
- [x] 7. Check what the numbers mean (Opus 5.6)

**Friday 25 December: a fair test**

- [x] 8. Decide units and periods (You)
- [x] 9. Write the data rules (Opus 5.6)
- [ ] 10. Check 20 flats by eye (You)
- [x] 11. Place the rent zones (Sonnet 5.6)
- [ ] 12. Check the 53 zone centres (You)
- [x] 13. Prepare the inputs (Sonnet 5.6)
- [x] 14. Lock away half of the Tirana flats (Opus 5.6)
- [x] 15. Build the simple baseline (Sonnet 5.6)

**Saturday 26 December: learn from other cities**

- [x] 16. Write the API contract (Opus 5.6)
- [x] 17. Read and freeze the contract (You)
- [x] 18. Create example data (Sonnet 5.6)
- [x] 19. Agree the pass marks (You)
- [x] 20. Learn from the other cities (Sonnet 5.6)
- [x] 21. Share one flat across all screens (Opus 5.6)
- [x] 22. Build the flat form (Sonnet 5.6)

**Sunday 27 December: adapt to Tirana**

- [x] 23. Adapt the price model to Tirana (Opus 5.6)
- [x] 24. Decide about the full data (You)
- [x] 25. Build the nights model (Opus 5.6)
- [x] 26. Add honest ranges (Opus 5.6)
- [x] 27. Predict yearly income (Opus 5.6)
- [x] 28. Show the hexagon map (Sonnet 5.6)
- [x] 29. Add map layers and warnings (Sonnet 5.6)

**Monday 28 December: reasons, money and the leak hunt**

- [x] 30. Explain the price in euros (Opus 5.6)
- [x] 31. Work out the upgrades (Sonnet 5.6)
- [x] 32. Build the money calculations (Opus 5.6)
- [x] 33. Check the money by hand (You)
- [x] 34. Simulator: the four main results (Sonnet 5.6)
- [x] 35. Open a hexagon (Sonnet 5.6)
- [x] 36. Hunt for leaks (Opus 5.6)

**Tuesday 29 December: real predictions**

- [x] 37. Read the leak report (You)
- [x] 38. Fix the leaks (Opus 5.6)
- [x] 39. Go or no-go (You)
- [ ] 40. One command that trains everything (Sonnet 5.6)
- [ ] 41. Live prediction for one flat (Sonnet 5.6)
- [ ] 42. Live predictions for the map (Sonnet 5.6)
- [x] 43. Simulator: Airbnb or a tenant (Sonnet 5.6)

**Wednesday 30 December: a full Simulator**

- [ ] 44. Simulator: similar flats (Sonnet 5.6)
- [x] 45. Simulator: stress test (Sonnet 5.6)
- [ ] 46. Simulator: why this price, and upgrades (Sonnet 5.6)
- [ ] 47. Build the season model (Opus 5.6)
- [ ] 48. Simulator: income over the year (Sonnet 5.6)
- [ ] 49. Remove timing bugs (Opus 5.6)

**Thursday 31 December: groups**

- [ ] 50. Group flats by rhythm (Opus 5.6)
- [ ] 51. Group flats by market (Opus 5.6)
- [ ] 52. Name the groups (You)
- [ ] 53. Show the groups in the app (Sonnet 5.6)
- [ ] 54. Find suspicious calendars (Sonnet 5.6)
- [ ] 55. Look at 20 suspicious flats (You)

**Friday 1 January: long-term rent**

- [ ] 56. Build the rent estimate (Sonnet 5.6)
- [ ] 57. "Estimate it for me" (Sonnet 5.6)
- [ ] 58. "I know my price" (Sonnet 5.6)
- [ ] 59. Map layer: Airbnb or long-term (Sonnet 5.6)
- [ ] 60. Open the AI account (You)
- [ ] 61. Write the plain-language summary (Opus 5.6)

**Saturday 2 January: the final test**

- [ ] 62. Write the final test script (Opus 5.6)
- [ ] 63. Run the final test once (You)
- [ ] 64. Explain the ten worst errors (You)
- [ ] 65. Build the Accuracy page (Sonnet 5.6)
- [ ] 66. Build Guess the price (Sonnet 5.6)
- [ ] 67. Set the risk limits (You)
- [ ] 68. Build the Decision Card (Sonnet 5.6)

**Sunday 3 January: finish the app**

- [ ] 69. Print and share the card (Sonnet 5.6)
- [ ] 70. Add "Explain in plain words" (Sonnet 5.6)
- [ ] 71. Check the summaries (You)
- [ ] 72. Finish the homepage (Sonnet 5.6)
- [ ] 73. Add the full-map preview (Sonnet 5.6)
- [ ] 74. Test the five main paths (Sonnet 5.6)
- [ ] 75. Check phones and accessibility (Sonnet 5.6)
- [ ] 76. Watch three people use it (You)

**Monday 4 January: freeze and prepare**

- [ ] 77. Hunt for the last bugs (Opus 5.6)
- [ ] 78. Choose the last fixes (You)
- [ ] 79. Fix them (Sonnet 5.6)
- [ ] 80. Write the README and notebook (Sonnet 5.6)
- [ ] 81. Prepare the five answers (Sonnet 5.6)
- [ ] 82. Draft the poster and demo script (Sonnet 5.6)
- [ ] 83. Rehearse twice (You)

**Tuesday 5 January: delivery**

- [ ] 84. Hand in the repository (You)
- [ ] 85. Give the demo (You)

## If you fall behind

Drop these first, in this order: 73 (preview with example data), 59 (extra map layer), 57 and 58 (keep the typed rent), 51 (use bedroom count instead).
Never skip: 8 (currency), 33 (money check), 14 (locked test flats), 36 (leak hunt), 63 (final test).

---

# Thursday 24 December: data

All data is loaded, and you know what the numbers mean.

## 1. Bring the repository up to date

**Who:** You  
**Needs:** nothing

The setup prompt has already run. Save this file as `docs/plan.md`, then run `roostworth-update-prompt.md` once in Claude Code. Push the result to GitHub.

**Done when:** `python start.py` still opens the app, and `docs/decisions.md` shows the decisions of 24 December.

## 2. Put the data in place

**Who:** You  
**Needs:** 1

Everything goes in `downloads/`, which stays out of Git:
- `kaggle/`: `listings.parquet` and `past_rates.parquet` from the AirROI Europe dataset on Kaggle
- `airroi/tirana/`, `airroi/belgrade/`, `airroi/novi-sad/`, `airroi/sofia/`, `airroi/skopje/`: Listings Data and Past Calendar Rates (Parquet) from the AirROI data portal
- `osm/`: `albania-latest-free.gpkg.zip` from Geofabrik

**Done when:** Each folder holds its files. Write down how many listings each one has.

## 3. Write to AirROI

**Who:** You  
**Needs:** nothing

Send the student request to admin@airroi.com and through their contact form. Attach proof that you are students.

**Done when:** Sent. You decide what to do on 27 December, with or without an answer.

## 4. Load all listings

**Who:** Claude, Sonnet 5.6  
**Needs:** 2

```text
Build the listings part of ml/load.py. It reads every source in data/sources.json and writes one table, data/raw/listings.parquet.
Keep a column only if it is in this list: listing_id, listing_type, room_type, country, city, latitude, longitude, guests, bedrooms, beds, baths, amenities, instant_book, professional_management, min_nights, exact_location, currency, cleaning_fee, num_reviews, ttm_revenue, ttm_revenue_native, ttm_avg_rate, ttm_avg_rate_native, ttm_occupancy, ttm_adjusted_occupancy, ttm_avg_length_of_stay, ttm_reserved_days, ttm_blocked_days, ttm_available_days, ttm_total_days.
Add source and is_tirana. Decide is_tirana by position (latitude 41.27 to 41.38, longitude 19.72 to 19.90), not by name, because sources spell the city differently. The Kaggle file and the AirROI files do not have the same columns, so show me which ones each source lacks.
Replace listing_id with our own flat_id. The same listing in two sources gets the same flat_id. Save the link only in downloads/id_map.parquet.
Write data/raw/manifest.json: rows, SHA-256 and snapshot date per source. Fill in docs/data.md.
Tests use a tiny made-up sample: no other column gets through, and running twice gives the same file.
```

**You check:** About 311 different Tirana flats, and no host names in the file.

## 5. Load the calendars

**Who:** Claude, Sonnet 5.6  
**Needs:** 4

```text
Add the calendars to ml/load.py. Read the monthly rates of every source into data/raw/calendar.parquet, with source and flat_id in place of listing_id, using only the columns that all sources share.
Report per source: the first and last month, how many flats have 12 months, and how many rows match no listing.
Test: one row per source, flat and month.
```

**You check:** You know which 12 months each source covers.

## 6. Cut out the map of Tirana

**Who:** Claude, Sonnet 5.6  
**Needs:** 4

```text
Add OpenStreetMap to ml/load.py. Look at the layers of the GeoPackage first. The file is in downloads/osm/. Use the box that covers all Tirana listings plus 1 km.
- Places (cafes, restaurants, bars and nightclubs, bus stops, parks, tourist sights): data/map/places.parquet, with type and position.
- Roads, water and parks: three simplified GeoJSON files in web/public/map/, each under 3 MB.
Show the number of places of each type.
```

**You check:** The numbers of cafes and parks look believable.

## 7. Check what the numbers mean

**Who:** Claude, Opus 5.6  
**Needs:** 5

```text
Do not build anything yet. Answer these questions with evidence in docs/units.md:
1. Currency. AirROI says it measures in US dollars and converts to the local currency. Is the ratio between the native and the plain columns the same for all flats of one country?
2. Rate. Does rate x reserved days equal revenue? The average may include nights that were not booked.
3. Nights. Does ttm_occupancy equal reserved days divided by 365? How are blocked days treated?
4. Two periods. The Kaggle file and the AirROI files cover different years. For flats that appear in both, how did price and nights change, for Tirana and for the other cities?
5. Is our sample too good? Compare our Tirana flats with the whole market in data/reference/market_report.json: average rate and share of nights.
For each question: the check, the result, how sure you are, and what you recommend. We decide.
```

---

# Friday 25 December: a fair test

One clean table, zone rents on the map, and half of Tirana locked away.

## 8. Decide units and periods

**Who:** You  
**Needs:** 7

Read `docs/units.md`. The rate and nights columns are already in `docs/decisions.md`. Choose the limit for blocked nights, the dollar-to-euro rate, and how to bring older prices to the level of November 2026. If your sample is better than the market, decide how to say so in the app.

**Done when:** All four choices are in `docs/decisions.md`, and the euro rate is in `data/reference/currency.json`.

## 9. Write the data rules

**Who:** Claude, Opus 5.6  
**Needs:** 8

```text
Build ml/contract.py with pandera, following docs/decisions.md. Write data/processed/flats.parquet with one row per flat:
flat_id, source, city, country, is_tirana, lat, lng, listing_type, bedrooms, guests, beds, baths, amenities, min_nights, instant_book, professional_management, cleaning_fee_usd, rate_usd, nights_share (0 to 1), income_usd, blocked_days, num_reviews, avg_stay.
A flat in two sources counts once. Take the source that docs/decisions.md names. Save prices and income in dollars without the factor for older Tirana prices. Task 14 applies it.
Filters, each counted in data/processed/filters.json: entire homes, 12 calendar months, no missing target, blocked nights within the limit in docs/decisions.md. Tirana: 5 to 500 euros. Flats around Tirana but outside the city box are dropped, so that they do not hide in the other cities. Other cities: at least 100 flats, without the cheapest and dearest 1%.
Also write downloads/check_20.csv: 20 random Tirana flats, their Airbnb address and our values. It must stay out of Git.
Tests: good rows pass. A wrong unit, a repeated flat and a share above 1 fail.
```

**You check:** The dropped rows make sense, and you know how many Tirana flats are left.

## 10. Check 20 flats by eye

**Who:** You  
**Needs:** 9

Open the 20 flats in `downloads/check_20.csv` on Airbnb. Compare position, bedrooms and rough price.

**Done when:** At least 18 of 20 look right. If not, go back to the units.

## 11. Place the rent zones

**Who:** Claude, Sonnet 5.6  
**Needs:** 6

```text
data/reference/rent_zones.csv has 54 zones without positions. Suggest a centre for each from place and street names in the OpenStreetMap file in downloads/. Leave out "Periferi", which is not one place.
These centres are used twice: as an input for the price model, and for the long-term rent. Fill lat and lng. Write docs/zone-check.md: each zone, how you found it, how sure you are, and an openstreetmap.org link with a marker.
```

## 12. Check the 53 zone centres

**Who:** You  
**Needs:** 11

Open the links in `docs/zone-check.md`, the unsure ones first. Correct wrong positions in the CSV.

**Done when:** No zone is in the wrong part of the city.

## 13. Prepare the inputs

**Who:** Claude, Sonnet 5.6  
**Needs:** 9, 12

```text
Build ml/features.py and ml/zones.py.
FOR EVERY CITY: bedrooms, guests, beds, baths, amenities as yes/no columns, and the distance to the centre, in km and relative to that city's typical distance. The centre is Skanderbeg Square (41.3275, 19.8187) for Tirana, and the middle of the listings (median position) for the others. Use minimum nights, instant booking, professional management and cleaning fee only if all sources have them.
FOR TIRANA ONLY: the H3 cell at resolution 8, the number of places of each type within 500 m, the distance zone (centre under 1.5 km, middle up to 3.5 km, edge beyond), and zone_rent_level: the rent of the nearest zone in rent_zones.csv divided by 660, the middle of all zones.
Save the lists in ml/feature_list.json. H3 cell and city name are for grouping only, never inputs.
Tests: a pin in Ish Blloku has a zone_rent_level of 1.17. No banned input from CLAUDE.md is in the lists.
```

**You check:** Look at five Tirana flats. Distance, zone and nearby places are right.

## 14. Lock away half of the Tirana flats

**Who:** Claude, Opus 5.6  
**Needs:** 13

```text
Build ml/split.py. Divide the Tirana flats into two halves, tuning and test, whole H3 cells at a time.
Both halves need flats from the centre, the middle and the edge. Try 1,000 random divisions with seed 42 and take the most balanced one by distance zone and bedrooms. Never look at prices or nights while choosing. Save the cells in data/processed/test_cells.json.
load_other_cities() returns everything outside Tirana. load_tuning() returns the tuning half. load_test() raises an error unless FINAL_TEST=1 is set.
After the split, measure the factor for older Tirana prices on the tuning half only, as docs/decisions.md describes, and record it. Apply it to the price and income of the Kaggle rows in both halves.
Tests: no cell and no flat is in both halves. No Tirana flat is in load_other_cities(). load_test() fails without the variable.
Print how many flats of each distance zone and bedroom count are in each half.
```

**You check:** Both halves look alike.

## 15. Build the simple baseline

**Who:** Claude, Sonnet 5.6  
**Needs:** 14

```text
Build ml/baseline.py. The baseline is the median rate of flats with the same bedrooms in the same distance zone. With fewer than five such flats, use the same bedrooms in the whole city. Do the same for nights_share.
Score it on the tuning half with 5 folds, whole H3 cells at a time: rate in euros and percent, nights in percentage points. Save to models/validation.json.
Fill the matching parts of notebooks/01, 02 and notebook.ipynb by calling these functions.
```

**You check:** Explain the baseline in one sentence. You will be asked on 5 January.

---

# Saturday 26 December: learn from other cities

The first model, and an app that works with example data.

## 16. Write the API contract

**Who:** Claude, Opus 5.6  
**Needs:** 13

```text
Write the complete contract between models and app in api/schemas.py, as Pydantic models with limits and a short description for every field.
Shared: Flat (listing_type, bedrooms 0 to 6 with 0 as studio, guests 1 to 16, beds, baths in steps of 0.5, amenities and other inputs from ml/feature_list.json), Pin inside Tirana, Range (low, likely, high in order). Every answer carries example, model_version and data_date. Money is in euros.
- POST /predict: flat, pin. Rate, nights and income as Range, with income.likely = rate.likely x nights.likely x 365. baseline_rate, base_rate, reasons (label and euros, adding up to rate.likely), upgrades (amenity, rate gain, income gain), area facts (cell, distance_zone, zone_rent_level, evidence: real flats within 1 km, uncertain, typical error in this distance zone)
- POST /predict-grid: flat. Per cell: rate, nights, income, evidence, uncertain, distance_zone, typical_rent (may be empty). Also the rounded positions of our real flats, for the dots
- POST /season: flat, pin. Twelve months of nights, rate and income as Range, plus winter and summer income
- POST /segment: flat, pin, predicted rate. Name, size, typical rate, typical stay, description
- POST /similar: flat, pin. 15 flats: rounded position, bedrooms, guests, rate, nights, distance
- GET /quiz: one flat with pin, real_rate, predicted Range, baseline_rate
- POST /rent-estimate: type, optional m2, pin, features. Range, cluster, steps (label, factor, running rent), other clusters
- POST /explain: language (en or sq) and finished numbers. Text and source (llm or template)
There is no number of rivals: our sample cannot show it.
Also ModelReport for models/model_report.json: four versions compared (baseline, Tirana only, other cities without tuning, other cities with tuning) with errors and intervals, coverage, error per distance zone, ten worst flats, suspicious-calendar comparison, number of flats and cities used, limits.
Run npm run types. Write docs/contract.md, one page in plain words. List open questions.
```

## 17. Read and freeze the contract

**Who:** You  
**Needs:** 16

Both read `docs/contract.md` and check it against each screen.

**Done when:** You both agree. From now on, removing or changing a field needs both of you.

## 18. Create example data

**Who:** Claude, Sonnet 5.6  
**Needs:** 17

```text
Write api/examples/*.json for every endpoint and for the model report, with example set to true. Until an endpoint is real, it returns its example.
Base them on one flat: 55 euros (47 to 63), 52% of nights (44% to 60%), 10,439 euros a year. Give /predict-grid about 60 real H3 resolution 8 cells around Skanderbeg Square.
Tests: every example matches its schema, reasons add up to the rate, months add up to the year.
```

## 19. Agree the pass marks

**Who:** You  
**Needs:** 15

Do this before you see any model result. Suggested: the tuned model has a lower error than the baseline and than Tirana alone, the 95% interval of its gain over the baseline is above zero, and 70% to 90% of real values fall inside the 80% range.

**Done when:** Written in `docs/decisions.md`.

## 20. Learn from the other cities

**Who:** Claude, Sonnet 5.6  
**Needs:** 14

```text
Build ml/pipelines.py, ml/europe.py and tune.py. This is step 1: a price model that has never seen Tirana.
Target: the logarithm of rate divided by the typical (median) rate of the same city and source. So the model learns "20% dearer than usual here", not dollars. Inputs: only those that exist for every city.
Compare Ridge, Random Forest and HistGradientBoosting with one shared pipeline builder. Validate with 5 folds, whole cities at a time, so each model is judged on cities it has never seen. Every city counts the same. Tune each model once and save the settings in ml/best_params.json.
Train two versions: all of Europe, and similar city-break cities (Belgrade, Novi Sad, Sofia, Skopje, Bucharest, Sarajevo, Thessaloniki, if they are in the data).
Add the scores to models/validation.json and notebooks/03.
Tests: no Tirana flat gets in. No city is in two folds. Same score twice.
```

**You check:** You can say in one sentence what this model has learned.

## 21. Share one flat across all screens

**Who:** Claude, Opus 5.6  
**Needs:** 18

```text
Build web/lib/flat.ts and web/components/app/flat-provider.tsx. All screens must show the same flat. Read web/AGENTS.md and the Next.js guide on search parameters first.
- The description of the flat and its pin live in the address after the question mark, so reload, Back and links work. Broken values fall back to defaults: 2 bedrooms, 4 guests, 2 beds, 1 bath, wifi, air conditioning, washer.
- Money (purchase price, yearly costs, owner costs, own rent) never goes there, to a server or into logs. Keep it in the browser, with safe handling when localStorage is not available.
- A share link puts both after the # sign, which browsers do not send to a server.
Offer useFlat() and useMoney(), and one Zod schema that matches the generated API types.
Tests: every field survives a round trip, broken addresses, no storage, no money after the question mark.
```

**You check:** Reload, press Back, and open a copied link.

## 22. Build the flat form

**Who:** Claude, Sonnet 5.6  
**Needs:** 21

```text
Build web/components/app/flat-form.tsx with shadcn Field, Input, Select, Checkbox and Slider. Place it on /map and /simulate.
Always visible: bedrooms, guests, beds, baths, main amenities. The rest sits under "More details".
Second part, "Your money", labelled "You entered": purchase price, yearly costs, own rent. Under yearly costs say: include Airbnb's fee, cleaning, electricity, water and internet.
A wrong value shows a plain sentence under its field and does not change the results. On phones the form opens as a sheet from a button such as "2 bedrooms, 4 guests".
Playwright tests: editing, wrong input, phone sheet, both themes.
```

**You check:** Fill it in at phone width. Nothing is unclear.

---

# Sunday 27 December: adapt to Tirana

The models know Tirana, and the map shows hexagons.

## 23. Adapt the price model to Tirana

**Who:** Claude, Opus 5.6  
**Needs:** 15, 19, 20

```text
Build ml/tirana.py. This is step 2: a small correction on top of the model from ml/europe.py, learned from the tuning half only.
Start from the prediction of step 1. Learn what is left over, on the log scale, with a Ridge model that has only a few inputs: a constant (Tirana's price level), the first prediction, zone_rent_level, distance to the centre and nearby places. Do not use warm_start: scikit-learn allows it only on the same data.
With 5 folds on the tuning half, whole H3 cells at a time, compare four versions:
A the baseline. B a simple Ridge on Tirana flats only. C step 1 without any Tirana information, so its relative price times the typical price of the other cities. D step 1 plus the correction.
For D, also decide: all of Europe or similar cities? With or without zone_rent_level? With or without nearby places? Keep an input only if it lowers the error.
Report errors in euros and percent with 95% intervals from resampling whole cells, and the error per distance zone. Save to models/validation.json and notebooks/03.
If B is as good as D, say so and recommend B, because it is simpler. Do not open the test half.
```

**You check:** D beats A, B and C. If not, you know why and you ship the better one.

## 24. Decide about the full data

**Who:** You  
**Needs:** 3, 23

If AirROI sends all 3,515 listings, put them in place of the Tirana sample, change one entry in `data/sources.json`, and repeat tasks 4 to 15 and task 23. If not, look at the errors by neighbourhood from task 23. If they differ a lot, the $50 export of 1,000 listings is worth considering.

**Done when:** The decision is in `docs/decisions.md`. After the final test, the data does not change any more.

## 25. Build the nights model

**Who:** Claude, Opus 5.6  
**Needs:** 23

```text
Do the same two steps for the share of nights booked, in ml/europe.py and ml/tirana.py.
Step 1, other cities. Target: nights_share minus the typical share of the same city and source. Inputs: the same as for price, plus the predicted relative price, plus the logarithm of actual divided by predicted price. The predicted price must come from a model that never saw that flat.
Step 2, Tirana. Correct the level, and at most two slopes, on the tuning half.
A new flat has no actual price, so in the app the ratio is 1. Score the model that way. Show the score with real ratios beside it, only to prove how flattering it would be.
Compare the same four versions as for price. This target is hard. If nothing beats the baseline, use the baseline with a wide range and say so.
```

**You check:** One of you explains the chained model aloud, without notes.

## 26. Add honest ranges

**Who:** Claude, Opus 5.6  
**Needs:** 25

```text
Build ml/ranges.py for rate and nights. Train the 10th and 90th percentile on the other cities. Then widen or narrow them with the errors of the tuning half, from folds that did not see the flat, until 80% of real values fall inside (conformalized quantile regression). Low, likely and high must always be in order, and nights stay between 0 and 1.
Report coverage overall and per distance zone in models/validation.json. With so few flats it will not be exactly 80%. Report it, do not force it.
Test the order on 500 made-up flats.
```

## 27. Predict yearly income

**Who:** Claude, Opus 5.6  
**Needs:** 26

```text
Build ml/income.py. income.likely = rate.likely x nights.likely x 365.
For low and high, take the pairs of errors from the tuning half: price and nights of the same flat, from folds that did not see it, with the ratio set to 1. Draw 1,000 pairs with seed 42, apply them to the prediction, and take the 10th and 90th percentile. Do not multiply the two lows.
Report coverage and the error against the baseline. Print ten tuning flats with real income and predicted range, using held-back predictions.
```

**You check:** Look at the ten flats. The ranges make sense.

## 28. Show the hexagon map

**Who:** Claude, Sonnet 5.6  
**Needs:** 6, 22

```text
Build /map with MapLibre and h3-js. No tiles or fonts from the internet.
Background: a style from web/public/map/ (roads, water, parks) in quiet theme colours, with the credit "© OpenStreetMap contributors".
Draw the cells from /predict-grid, coloured by yearly income. Every colour is a model prediction for the described flat in that cell. Use five colours, as CSS variables, low to high:
light: #E3B9C4 #CE8A9C #B25C74 #93304C #681F35
dark: #612C3E #7F384E #9F465F #BF5673 #D98A9E
Draw our real flats as small dots, from the rounded positions in the same answer.
Handle loading and failure. While example is true, show a small badge "Example data". Use TanStack Query.
```

**You check:** Switch the wifi off and reload. The map still works.

## 29. Add map layers and warnings

**Who:** Claude, Sonnet 5.6  
**Needs:** 28

```text
Extend /map. A toggle group switches the colour: income, price per night, nights booked, long-term rent (hidden while typical_rent is empty). Recolour without rebuilding the map.
Legend: five equal-sized groups with rounded limits.
Cells where uncertain is true are hatched. That will be most of them, so the hatching must stay calm and the colour readable. The legend says: "Hatched: few real flats nearby, so the model is guessing more."
Under the map, one line with real counts from the answer: "Predicted from N real listings in Tirana and M in other cities."
There is no layer for rivals.
Test: switching layers in both themes.
```

**You check:** Low and high are easy to tell apart in both themes, also when hatched.

---

# Monday 28 December: reasons, money and the leak hunt

You know why the model says what it says, and whether to trust it.

## 30. Explain the price in euros

**Who:** Claude, Opus 5.6  
**Needs:** 27

```text
Build ml/reasons.py. Explain one predicted rate as euro steps from a typical Tirana flat to this flat.
The prediction has two parts: the model from the other cities and the Tirana correction. Use SHAP for step 1 if it is a tree model, exact contributions for Ridge, and exact contributions for the correction. Add them up per input on the log scale, then share the total euro difference in proportion.
Combine distance, nearby places and zone_rent_level into one step, "location". Return the eight largest steps plus "everything else". Base plus steps must equal rate.likely within one cent. Handle contributions that cancel to almost zero.
Test 500 made-up flats. Then show me the reasons for three very different flats in plain sentences.
```

**You check:** The three explanations are believable to someone who knows Tirana.

## 31. Work out the upgrades

**Who:** Claude, Sonnet 5.6  
**Needs:** 30

```text
Add upgrades to ml/reasons.py. For each amenity the flat lacks, predict again with it switched on. Return the change in rate and in yearly income.
These are differences between similar flats, not proof that buying the item causes the gain. Say so in the docstring.
Test: an amenity the flat already has never appears.
```

## 32. Build the money calculations

**Who:** Claude, Opus 5.6  
**Needs:** 21

```text
Build web/lib/finance.ts: small pure functions, no rounding inside. Shares run from 0 to 1.
airbnbProfit = income - 15% x income - yearly costs, where income = rate x nights x 365
rentProfit = monthly rent x 12 x 0.95, less 15% tax, less owner costs (default 300)
breakEvenNights = (rentProfit + yearly costs) / 0.85 / (rate x 365)
return = profit / purchase price. paybackYears = purchase price / profit
emptyMonths = 12 x increase / (1 + increase)
stress: change nights, rate and costs by a share, then calculate again. Nights never exceed 1
compareOwnRent: more than 10% below the estimate, within 10%, above but inside the range, above the range
Keep tax, empty weeks and default costs in one settings object. Accept a Range too. Return null when a result makes no sense, never infinity or a negative payback.
Turn web/lib/finance.cases.json into tests that match to the cent. Add zero, negative profit and missing purchase price.
Then print every step for: 40 euros, 60% of nights, costs 2,500, purchase price 120,000, rent 600.
```

## 33. Check the money by hand

**Who:** You  
**Needs:** 32

Work through the printed example with a calculator, then two cases of your own. Confirm that 15% on rental income still applies to private hosts.

**Done when:** Results match to the cent. The tax source and date are in `docs/decisions.md`.

## 34. Simulator: the four main results

**Who:** Claude, Sonnet 5.6  
**Needs:** 22, 32

```text
Build /simulate: form on the left, results on the right, one column on phones.
Four NumberCards: price per night, nights booked and yearly income (Model predicted, with ranges), and yearly profit (App calculated, with range). All money comes from finance.ts.
Show the warnings from the area facts. Under the income always say: hosts who gave up are missing from this data, so averages look better than they are.
Handle loading, failure, example data and a missing pin. Test the main path in both themes.
```

## 35. Open a hexagon

**Who:** Claude, Sonnet 5.6  
**Needs:** 29

```text
Extend /map. Clicking a cell opens a side panel, from the bottom on phones: price and nights with ranges in NumberCard, the number of real flats within 1 km, the typical error in this distance zone, and the button "Test my flat here", which sets the pin and opens /simulate.
Add "Show as list": a sortable table with the same data, usable with the keyboard alone.
Test the panel, the list and the button.
```

## 36. Hunt for leaks

**Who:** Claude, Opus 5.6  
**Needs:** 31

```text
You did not write this code. Find reasons why our scores could be too good. Read ml/, tune.py and the tests. Do not change anything.
Check: is a Tirana flat hidden in the other cities, for example under another city name such as Tiranë, Kamëz or Kashar, or under another flat_id? Is the same flat in both halves, or two versions of it from two sources? Do Tirana's typical price, the zone rents, the period factor or the amenity list use the test half? Does information about a flat's own price or nights reach its inputs? Is a banned input used under any name? Is the nights model scored with ratio 1 everywhere? Was load_test() called? Is the baseline as strong as our rules allow? How many versions did we compare on the tuning half, and how much could that flatter the winner?
Run small experiments in a temporary folder where reading is not enough.
Write docs/leak-report.md: each finding with evidence, its likely effect on the score and the smallest fix, most important first. For things that are fine, say how you checked.
```

---

# Tuesday 29 December: real predictions

The app stops using example data for its main numbers.

## 37. Read the leak report

**Who:** You  
**Needs:** 36

Both read `docs/leak-report.md` and choose which findings to fix.

**Done when:** Each finding is marked fix or accept, with a reason.

## 38. Fix the leaks

**Who:** Claude, Opus 5.6  
**Needs:** 37

```text
Fix only the findings marked "fix" in docs/leak-report.md, one commit each, each with a test that failed before. Then run the validation again and show the scores before and after. A lower score is fine. An unexplained one is not.
```

## 39. Go or no-go

**Who:** You  
**Needs:** 24, 38

Compare the scores with your pass marks. If the tuned model fails, ship the simpler version that won, say so openly, and drop tasks 57 and 58.

**Done when:** The decision is in `docs/decisions.md`.

## 40. One command that trains everything

**Who:** Claude, Sonnet 5.6  
**Needs:** 39

```text
Build train.py. It rebuilds the models with the settings in ml/best_params.json, first on the other cities, then the correction on the tuning half. Price is the tuned model, nights are the version in NIGHTS_VERSION of ml/income.py (task 39). It never opens the test half and never searches for the settings of a model it saves.
One exception, for the ranges only: the held-back errors behind them come from folds that make their choices again, as in ranges_of_the_app() and incomes_of_the_app(). So the app gets the ranges we measured. The two widening numbers must match widen_by in models/validation.json.
Write these files:
- models/model.joblib: the complete price model in one object, step 1 and the correction with its option. Also the medians of the baseline for price and nights, and the averages over the tuning half that explain_rate() starts from. No rows of single flats, so /predict does not need the tuning half.
- models/nights.joblib: step 1 for nights and the level of Tirana.
- models/ranges.joblib: the 10th and 90th percentile models, the widening numbers for price and nights, and the paired price and nights errors for the income range.
- models/manifest.json: the data date, the sources and their row counts, the code version, the scikit-learn version and the SHA-256 of each model file.
Put the classes of saved objects in ml/, not in train.py, or the API cannot load them. If ml/reasons.py must change to use the saved averages, its results stay the same.
Everything about the data comes from data/sources.json. In docs/runbook.md, under "Replacing the sample with the full data", describe the way to the full dataset: replace the Tirana file, delete data/processed/test_cells.json so that no flat of the new test half gets into check_20.csv, then run in this order:
ml.load, ml.contract, ml.features, ml.split, ml.baseline, tune.py, ml.tirana, ml.ranges, ml.income, train.py.
ml.tirana must come after tune.py, because tune.py removes the Tirana settings from ml/best_params.json. Say there too that new scores mean deciding task 39 again.
Tests, on small made-up tables because the data is not in Git: running it twice gives the same predictions (with a small tolerance), the saved files give the same predictions after loading in a new process, the test half stays closed, and missing Tirana settings stop it with a clear message.
```

## 41. Live prediction for one flat

**Who:** Claude, Sonnet 5.6  
**Needs:** 18, 40

```text
Make /predict and /health real, following api/schemas.py exactly, with example set to false.
Load the saved files once at start-up. Refuse to start if a SHA-256 or the scikit-learn version does not match, with a clear message. Never train.
Return rate, nights, income, baseline, reasons, upgrades and area facts. Refuse pins outside the city.
Tests: the schema, bad input, a wrong fingerprint, and under 0.5 s on this laptop.
```

**You check:** Try five flats you know. The prices look normal.

## 42. Live predictions for the map

**Who:** Claude, Sonnet 5.6  
**Needs:** 41

```text
Make /predict-grid real. In train.py, build models/hex_table.parquet: one row for every H3 cell of the city at resolution 8, with the location inputs at the cell centre, the distance zone, zone_rent_level, evidence (real Tirana flats within 1 km, both halves, since a count reveals no price) and uncertain (evidence under 10).
Return the rounded positions of all our Tirana flats for the dots, without ids or prices. Take the error per distance zone from models/validation.json.
Predict all cells in one batch, under 1 s. Fill the area facts in /predict from the same table.
```

## 43. Simulator: Airbnb or a tenant

**Who:** Claude, Sonnet 5.6  
**Needs:** 33, 34

```text
Extend /simulate, using only finance.ts.
"Airbnb or a tenant": both yearly profits as two bars, the difference in words, and "Airbnb wins only above X% of nights booked". The monthly rent can be edited and is labelled "You entered".
"Is it worth buying?": return and payback for both, as ranges. Without a purchase price, show a short hint instead.
Tests: each option winning, a tie, and break-even above 100%, shown as "not even with every night booked".
```

**You check:** Show it to someone for one minute. They can say which option wins.

---

# Wednesday 30 December: a full Simulator

Everything about one flat on one screen.

## 44. Simulator: similar flats

**Who:** Claude, Sonnet 5.6  
**Needs:** 42, 43

```text
Make /similar real: the 15 nearest Tirana flats from the tuning half by the same inputs plus distance, positions rounded to 3 decimals, no ids. Show them on /simulate in a table and on a small map.
Test: a flat with the same details as a training flat finds it first.
```

## 45. Simulator: stress test

**Who:** Claude, Sonnet 5.6  
**Needs:** 43

```text
Add three sliders to /simulate: nights down to -40%, price down to -30%, costs up to +50%, and one button for -20%, -10% and +15%. They change profit, comparison and payback at once, without a request, through finance.ts. Show a clear "Stress test is on" note and a reset button.
```

## 46. Simulator: why this price, and upgrades

**Who:** Claude, Sonnet 5.6  
**Needs:** 34, 41

```text
Add two parts to /simulate.
WHY THIS PRICE: a waterfall chart from base_rate and reasons. The title uses the real price, such as "Why €55?". Up and down differ by sign and colour.
UPGRADES: missing amenities with the yearly income gain. The user can enter the cost of each, and the list sorts by gain per euro. Show only positive gains. Write "flats with this earn more", never "you will earn".
The chart needs "Show as table", a one-sentence summary for screen readers, and must be readable at 375 pixels.
Tests: the chart ends at the shown price, sorting is right.
```

## 47. Build the season model

**Who:** Claude, Opus 5.6  
**Needs:** 40

```text
Build ml/season.py. For each flat and month, model the share of nights and the rate relative to the flat's own yearly average.
Learn from the city-break cities with the shared pipeline and month as an input. Then correct each month's level with the tuning half, because Tirana has its own season.
It must beat this: Tirana's average monthly pattern in the tuning half. If it does not, use that pattern and say so. As a second check, compare the pattern with INSTAT's monthly nights for Albania.
The screens must agree: scale the months so that average nights equal nights.likely from /predict, no month above 100%, and income adds up to income.likely within one euro.
Add ranges per month from held-back errors, the scores to models/validation.json and notebooks/04, and the files to train.py.
```

## 48. Simulator: income over the year

**Who:** Claude, Sonnet 5.6  
**Needs:** 34, 47

```text
Make /season real and show it on /simulate: a line with a shaded range for twelve months of income, a switch for nights and price, and one sentence comparing winter and summer. Add "Show as table" and a summary for screen readers.
Test: the months match the yearly income on the card.
```

**You check:** The summer peak looks like Tirana.

## 49. Remove timing bugs

**Who:** Claude, Opus 5.6  
**Needs:** 35, 44, 45, 46, 48

```text
Make all screens reliable with live data.
- When fields change quickly or the service is slow, only the newest input may win, in all panels at the same time.
- While updating, keep the last result slightly dimmed. After a failure, keep it, mark it "not updated" and offer a retry.
- The same flat must show the same figures on /map and /simulate. Write a test that compares them.
- Report any difference between real answers and the contract, and fix the side that breaks it.
Test with an artificial delay and with a service that fails every third time.
```

**You check:** Type quickly in several fields. All panels settle on the same flat.

---

# Thursday 31 December: groups

The app shows how a flat's year looks and whom it competes with.

## 50. Group flats by rhythm

**Who:** Claude, Opus 5.6  
**Needs:** 47

```text
Build the rhythm part of ml/clusters.py. Input: the twelve monthly shares of nights of each flat, divided by its own average, for Tirana and the city-break cities, without flats booked under 10% of the year. Compare K-means and Ward for 2 to 6 groups.
Stability: repeat on 50 resamples and compare with the adjusted Rand index. Below 0.8 is not stable. If nothing is stable, use a simple rule: the share of nights in June to August.
Then show how the tuning flats of Tirana spread over the groups, for the whole city and for centre, middle and edge. We do not have enough flats to show a rhythm per hexagon.
Show me a table with size, monthly pattern, stability and your recommended number of groups. Do not name them. Stop there.
```

## 51. Group flats by market

**Who:** Claude, Opus 5.6  
**Needs:** 50

```text
Add segments to ml/clusters.py. Use Tirana and the similar cities, because Tirana alone is too small. Inputs known for a new flat: price relative to the city, bedrooms, guests, number of amenities, relative distance to the centre. Compare K-means and a Gaussian mixture for 3 to 6 groups, with the same stability check. If nothing is stable, use bedroom count.
Length of stay is unknown for a new flat, so use it only to describe the groups.
Show me a table with size, typical values for Tirana flats only, what sets each group apart, stability and your recommendation. Do not name them. Stop there.
```

## 52. Name the groups

**Who:** You  
**Needs:** 50, 51

Choose the number of groups and name each one together. Take names from the numbers, such as "small, central, short stays", not "trendy".

**Done when:** Names are in `docs/decisions.md`.

## 53. Show the groups in the app

**Who:** Claude, Sonnet 5.6  
**Needs:** 35, 44, 52

```text
Save our chosen groups and names in models/clusters.joblib and update train.py.
Make /segment real, using the flat's predicted price. Show "You compete in" on /simulate with name, typical price and typical stay.
Add one sentence about the usual rhythm of the flat's distance zone (centre, middle or edge) to the map panel and to the year chart. Do not colour the hexagons by rhythm.
```

## 54. Find suspicious calendars

**Who:** Claude, Sonnet 5.6  
**Needs:** 40

```text
Build ml/suspicious.py. A night the owner blocked can look like a booked night.
Flag a flat if nights_share is at least 0.85 and it has 2 reviews or fewer, or if its calendar is full in 10 or more months with 2 reviews or fewer. If the Kaggle file has no review count, say so and use only the sources that have one. As a second opinion, use an Isolation Forest that flags the same number. Show how much both agree.
Write downloads/check_suspicious.csv with up to 20 flagged Tirana flats and their Airbnb address. Keep it out of Git.
Score price and nights again on the tuning half without flagged flats, and save both results side by side in models/validation.json. Do not remove any flat from the main data.
```

## 55. Look at 20 suspicious flats

**Who:** You  
**Needs:** 54

Open the flats in `downloads/check_suspicious.csv`. How many look blocked rather than booked?

**Done when:** The number is written in `docs/lab-notes/`.

---

# Friday 1 January: long-term rent

A fair comparison with a normal tenant.

## 56. Build the rent estimate

**Who:** Claude, Sonnet 5.6  
**Needs:** 12, 42

```text
Build ml/rent.py and make /rent-estimate real. It is a formula, not a model. Read all numbers from data/reference/, never from code.
rent = cluster base x type factor x size factor x features
- cluster: from the zone centre nearest to the pin
- type: 0 bedrooms is studio, 1 is 1+1, 2 is 2+1, 3 is 3+1. For 4 or more, return no estimate and say why
- size: square root of m2 divided by the typical m2, kept between 0.85 and 1.15. Without m2, use 1
- features: multiplied, then kept between 0.70 and 1.25
- range: plus and minus the share for the type
Return each step and the same flat in the other clusters. Add typical_rent per cell to /predict-grid, from cluster and type only.
Tests: 2+1, 90 m2, cluster B, parking, no air conditioning gives 903, and 690 in cluster D. 2+1, 80 m2, cluster B, good view, no elevator on floor 4 gives 834.
```

**You check:** The rents look normal to someone who rents in Tirana.

## 57. "Estimate it for me"

**Who:** Claude, Sonnet 5.6  
**Needs:** 43, 56

```text
Add "Estimate it for me" to the rent part of /simulate. A small form: type (from bedrooms), square metres, and the features from rent_adjustments.json in groups.
Show the rent with its range, the label "Reference estimate", the steps one line each, and the same flat in the other parts of Tirana as a simple bar chart. "Use this rent" fills the comparison.
Say clearly: based on published asking rents, not signed contracts, and not learned by our model.
```

## 58. "I know my price"

**Who:** Claude, Sonnet 5.6  
**Needs:** 57

```text
Add "I know my price" to the rent part of /simulate, using compareOwnRent and emptyMonths:
- more than 10% below: you may be leaving money on the table, with the yearly amount
- within 10%: in line with similar flats
- above, but inside the range: high, but possible
- above the range: likely overpriced here, and name the areas where this price is ordinary
For a higher price add: "The extra stops paying off after X more empty months a year." The typed price always wins over the estimate.
Test: 1,050 against an estimate of 900 gives "high, but possible" and 1.7 months.
```

**You check:** Try a flat you know. The message is fair.

## 59. Map layer: Airbnb or long-term

**Who:** Claude, Sonnet 5.6  
**Needs:** 29, 32, 56

```text
Add the layer "Airbnb or long-term" to /map: Airbnb profit minus rent profit per cell, from finance.ts, with the user's costs and typical_rent. Add CSS variables, rent wins to Airbnb wins:
light: #93304C #B9717F #DDB9BE #ECE7E3 #E4D2B4 #CFAE7A #B98A46
dark: #BF5673 #93495F #653A49 #473840 #6B5537 #927040 #B98A46
The middle colour means about equal. Say in the panel which option wins and by how much. Hide the layer while typical_rent is empty.
```

## 60. Open the AI account

**Who:** You  
**Needs:** nothing

Open a Groq API account. On a paid plan, set a monthly spending limit; the free plan has none. Put the key and `LLM_MODEL=openai/gpt-oss-120b` in `.env`. Never paste the key into a chat.

**Done when:** The key is in `.env` only.

## 61. Write the plain-language summary

**Who:** Claude, Opus 5.6  
**Needs:** 41, 60

```text
Build api/explain.py and make /explain real. Read the current Groq API documentation first. Call it with httpx, which is already in requirements.txt. No new package.
Input: only the finished numbers and options in api/schemas.py. Never a pin, address, name or free text.
Output: three or four short sentences in English or Albanian for an owner without financial training. Numbers as digits. No advice and no numbers of its own.
Check: every number in the answer must match an input, allowing normal rounding. Understand 5,700 and 5.5 in English, 5.700 and 5,5 in Albanian. One unknown number means the answer is thrown away.
Fallback: after 6 seconds, an error, a missing key or a failed check, fill a fixed template from api/templates/en.txt or sq.txt. Cache answers in memory. Log only time, language and source.
Write the English template, and an Albanian draft marked DRAFT. Tests use a fake client, never the network.
Then create 40 real summaries, 20 per language, in docs/summary-check.md with the input beside each.
```

---

# Saturday 2 January: the final test

The honest result, and the screens that show it.

## 62. Write the final test script

**Who:** Claude, Opus 5.6  
**Needs:** 53, 54, 56

```text
Build ml/evaluate.py. It must be right the first time, because the real test runs once.
--dry-run runs everything with one tuning fold playing the test half. --final uses the real test half, asks me to type YES, sets FINAL_TEST itself, and refuses to run if models/final_test.json exists.
Score four versions on the same flats: baseline, Tirana only, other cities without tuning, other cities with tuning. We have already chosen what ships. The test only reports, it does not choose.
Measure: rate in euros and percent, nights in percentage points with ratio 1, income in euros, the gain over the baseline and over Tirana only, and the share of real values inside the ranges. 95% intervals from 1,000 resamples of whole H3 cells. Error per distance zone. The ten worst flats, without ids.
Write models/final_test.json, models/model_report.json in the shape of api/schemas.py, and data/processed/quiz.json with up to 60 test flats. Make /quiz real.
Tests: known answers on a tiny made-up set, and refusal of a second run.
Run only the dry run. Do NOT run --final.
```

**You check:** Nothing is missing in the dry run.

## 63. Run the final test once

**Who:** You  
**Needs:** 62

Merge all model work first. Then run `python -m ml.evaluate --final` together. After this, the models and the data do not change.

**Done when:** You accept the result, good or bad.

## 64. Explain the ten worst errors

**Who:** You  
**Needs:** 63

Look at the ten worst flats in `models/final_test.json`. Write one line for each in `docs/failures.md`: why was the model wrong?

**Done when:** You can present one failure in your own words.

## 65. Build the Accuracy page

**Who:** Claude, Sonnet 5.6  
**Needs:** 64

```text
Build /model from ../models/model_report.json, in plain words.
Start with one chart: the typical price error of the four versions side by side, with their intervals. The title says what it shows, for example "Learning from other cities, then adapting to Tirana, works best", but only if that is the result.
Then: the gain over the baseline, how often real values fall inside the ranges, the error for centre, middle and edge, the ten worst flats with reasons from docs/failures.md, and the suspicious-calendar comparison.
List the limits: a sample, not the whole market. Estimates, not bookings. Only surviving hosts. One year only. Similar flats, not causes.
Explain every term in one short sentence. The chart needs a table view. Test a missing report and both themes.
```

## 66. Build Guess the price

**Who:** Claude, Sonnet 5.6  
**Needs:** 63

```text
Build /guess. Show a flat from /quiz with details, amenities and a pin. The player types a nightly price, then sees four values: their guess, the model with its range, the baseline and the real price.
Keep a running score: average error of player, model and baseline, and rounds won. No flat repeats within a game. Add "Start again" and a large presentation view that is readable from the back of a classroom.
Test the scoring and that no flat repeats.
```

**You check:** Play five rounds together.

## 67. Set the risk limits

**Who:** You  
**Needs:** 43

Decide when the Decision Card warns a buyer. Suggested: winter income under half of summer, fewer than 10 real flats nearby, nights below break-even, a difference under 10%, payback over 30 years.

**Done when:** The limits are in `docs/decisions.md`.

## 68. Build the Decision Card

**Who:** Claude, Sonnet 5.6  
**Needs:** 48, 53, 57, 67

```text
Build /card: one page that someone takes to a viewing or a bank.
Show the flat and its area, both yearly profits with ranges, the difference, break-even nights, payback, rhythm, segment, space for the summary, data date, model version, source labels, and "Estimates, not financial advice".
Add the three most serious risks from fixed rules in web/lib/risks.ts, with our limits from docs/decisions.md and one more rule: the model's error is higher than usual in this distance zone. Each is one plain sentence with its number. If fewer apply, show fewer.
Test every rule at its limit.
```

---

# Sunday 3 January: finish the app

Everything is built, and other people have tried it.

## 69. Print and share the card

**Who:** Claude, Sonnet 5.6  
**Needs:** 68

```text
Add a print style for /card: one A4 page, black and burgundy on white, also from the dark theme. "Save as PDF" opens the print window.
"Copy link" uses the share link from flat.ts and says that it contains the purchase price.
Tests: one page in both themes, and the link restores the same card.
```

**You check:** Print it once on paper. You would hand it to a bank.

## 70. Add "Explain in plain words"

**Who:** Claude, Sonnet 5.6  
**Needs:** 61, 68

```text
Add the button to /simulate and /card, with English or Albanian. Under it say that the shown numbers, including money figures, go to an AI service.
The app prints the winner above the text, from finance.ts. The text never replaces it. Mark the text as written by AI, or as standard text when source is template.
A new flat clears the old text. On the card the text is printed too, and it still fits one A4 page.
Tests: both languages, template, slow answer, changing the flat while waiting.
```

## 71. Check the summaries

**Who:** You  
**Needs:** 61

A native speaker rewrites the Albanian template. Then read all 40 summaries in `docs/summary-check.md`. The check proves that a number exists, not that the sentence uses it correctly.

**Done when:** No misleading summary. If more than one is, use only the standard text.

## 72. Finish the homepage

**Who:** Claude, Sonnet 5.6  
**Needs:** 42, 65

```text
Finish the homepage. Hero from the shell: "What would this flat earn in Tirana?", bedrooms and guests, "Show my map", which opens /map with the same choices.
Then: four outcomes, one worked example with the real components, the four source labels, the real accuracy with a link to /model, and a footer with data credits, licences, data date and "Estimates, not financial advice".
No invented figures, quotes or logos. The text loads before the map. Check 1280, 768 and 375 pixels in both themes.
```

**You check:** Read the text aloud once and change what sounds wrong.

## 73. Add the full-map preview

**Who:** Claude, Sonnet 5.6  
**Needs:** 59, 72

```text
Optional. Skip it if you are behind.
Add a switch on /map, off by default: "Preview: the map with all 3,515 listings (example data)". When it is on, show made-up dots, a made-up number of rivals per hexagon and a made-up rhythm per hexagon.
Create the made-up data with a small script and a fixed seed, and save it only in web/public/example/. It never goes through the API and never replaces a prediction: price, nights, income and rent keep their real values.
While the switch is on, a clear label stays on the map: "Example data". It is not part of the Decision Card, the Accuracy page or any printed page.
Test: the switch is off on load, the label is visible while it is on, and nothing in ml/, api/ or train.py reads that folder.
```

## 74. Test the five main paths

**Who:** Claude, Sonnet 5.6  
**Needs:** 66, 69, 70, 72, 73

```text
Do not add features. Write Playwright tests in both themes for: homepage to map, map to Simulator, Simulator to Decision Card, one round of Guess the price, and opening a copied link.
Then run all five with python start.py --demo and all outside addresses blocked. The summary must fall back to its template.
Fix small problems. List larger ones in docs/open-issues.md, most serious first. Never weaken a test to make it pass.
```

**You check:** Repeat one path yourself with the wifi off.

## 75. Check phones and accessibility

**Who:** Claude, Sonnet 5.6  
**Needs:** 66, 69, 70, 72, 73

```text
Check every page at 375, 768 and 1280 pixels: nothing cut off, no sideways scrolling. Check with axe and the keyboard alone: contrast, labels, focus order, tables for charts and map.
Search the interface for example data, "TODO", missing source labels and figures without a unit.
Fix small problems. Add larger ones to docs/open-issues.md.
```

## 76. Watch three people use it

**Who:** You  
**Needs:** 74

Give three people the app and do not help. Write down every place where they stop.

**Done when:** Notes are in `docs/user-test.md`.

---

# Monday 4 January: freeze and prepare

Only repairs, then practice. No new features.

## 77. Hunt for the last bugs

**Who:** Claude, Opus 5.6  
**Needs:** 75, 76

```text
You did not write this code. Read docs/user-test.md, docs/open-issues.md and docs/decisions.md. Use the app like a sceptical flat owner and like an examiner who wants to break it.
Look for: figures that disagree between screens, wording that promises income, wrong units, results from an earlier flat, extreme inputs, anything that breaks without wifi, and personal data in the repository or its history.
Do not fix anything. Give me the list, ordered by how much each would hurt the demo.
```

## 78. Choose the last fixes

**Who:** You  
**Needs:** 77

Pick only what would hurt the demo. Leave the rest in `docs/open-issues.md`.

**Done when:** A short list.

## 79. Fix them

**Who:** Claude, Sonnet 5.6  
**Needs:** 78

```text
Fix only the problems I list here, one commit each, each with a test. Do not change models, the contract or the design.
My list: ...
```

## 80. Write the README and notebook

**Who:** Claude, Sonnet 5.6  
**Needs:** 63

```text
README.md: what the app does, how it learned from other cities and adapted to Tirana, the result in three sentences with its range and the baseline, how to run it on macOS, Linux and Windows, how to rebuild the models, how to replace the sample with the full dataset, limits, data credits and licences.
notebook.ipynb: one readable story from question to conclusion that calls our functions. It runs from top to bottom without the original downloads and reads the saved final result instead of opening the test set.
Every number comes from a saved file in models/ or data/. Then clone the repository into a temporary folder, follow the README exactly and report every step that failed.
```

## 81. Prepare the five answers

**Who:** Claude, Sonnet 5.6  
**Needs:** 64

```text
Write docs/questions.md with draft answers, at most five plain sentences each, using only our saved results and docs/lab-notes/:
1. What is your baseline, and how much did you beat it by, give or take?
2. Why should we trust your data?
3. Show us one case where your work fails. Why there?
4. What did you try that did not work, and what did it teach you?
5. If someone used what you built tomorrow, what should worry them?
```

**You check:** Rewrite them in your own words.

## 82. Draft the poster and demo script

**Who:** Claude, Sonnet 5.6  
**Needs:** 63

```text
Use only numbers from models/final_test.json and data/raw/manifest.json.
docs/poster.html: one page in our brand, readable in thirty seconds: question, data in one line, the four versions compared, result with range against the baseline, one map picture, one honest failure, what the app does. I will give you the section order from Project 4 of the handbook: ...
docs/demo.md: who says what and what is on screen, for two speakers. A flat from the audience on the map, the Simulator, Airbnb or a tenant, one round of Guess the price with the class, one failure, the close. Add a plan for a slow start, no wifi, a strange input and a question we cannot answer.
```

## 83. Rehearse twice

**Who:** You  
**Needs:** 79, 80, 81, 82

Finish the poster. Rehearse twice on the demo laptop with the wifi off. Ask each other the five questions.

**Done when:** Both of you can answer all five without notes.

---

# Tuesday 5 January: delivery

Hand in and present.

## 84. Hand in the repository

**Who:** You  
**Needs:** 83

In the morning, clone it fresh, start it once, then hand it in.

**Done when:** The fresh copy starts, and the hand-in is confirmed.

## 85. Give the demo

**Who:** You  
**Needs:** 84

Start both laptops before class with `python start.py --demo`.

**Done when:** Done.