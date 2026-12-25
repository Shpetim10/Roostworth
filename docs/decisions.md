# Decisions

| Date | Decision | Reason |
| --- | --- | --- |
| 23 Dec 2026 | The project is called Roostworth | "Roost", a place to settle, plus "worth" |
| 23 Dec 2026 | Next.js for the whole interface, FastAPI for the models | Approved by the instructor. No Streamlit |
| 23 Dec 2026 | No deployment, accounts or database for now | Not needed for the course. The app runs on one laptop |
| 23 Dec 2026 | Homepage, dark theme and long-term rent estimator are all in | The agents carry the extra work |
| 23 Dec 2026 | AirROI snapshot of 30 November 2026 (replaced on 24 Dec 2026) | The current one. Licence CC BY-NC 4.0 |
| 23 Dec 2026 | No models that read text. A small LLM only words finished numbers | Scope |
| 23 Dec 2026 | Test set: 20% of flats, whole H3 resolution 8 hexagons (replaced on 24 Dec 2026) | Flats in one building stay on the same side |
| 23 Dec 2026 | Baseline: median price for the same bedrooms in the hexagon, then in the ring around it, then in the city (replaced on 24 Dec 2026) | A test flat's own hexagon has no training listings |
| 23 Dec 2026 | The nights model is tested with the price ratio set to 1 | A new flat has no real price yet |
| 24 Dec 2026 | Train price and nights on AirROI's Kaggle data for Europe without Tirana. Adapt with one half of our Tirana flats. Test once on the other half | The free download holds 100 of 3,515 Tirana listings. We have about 311 in total |
| 24 Dec 2026 | The two halves are divided by whole H3 resolution 8 hexagons, balanced over centre, middle and edge | Neighbouring flats stay together, and no area is missing in the test |
| 24 Dec 2026 | Models learn prices relative to the typical price of each city | Otherwise they bring the price level of other cities to Tirana |
| 24 Dec 2026 | The rent level of the zone, from our 54 real zone rents, is an input for Tirana. It stays only if it lowers the error | Expensive zones measured by real rents, not by our opinion |
| 24 Dec 2026 | Baseline: median for the same bedrooms in the same distance zone, then in the city | Too few flats per hexagon |
| 24 Dec 2026 | We compare four versions: baseline, Tirana only, other cities without tuning, other cities with tuning | Shows whether the extra data helps |
| 24 Dec 2026 | The map shows a prediction in every hexagon, hatched where few real flats are near, and real flats as dots. No rivals and no rhythm per hexagon | Our sample cannot show them |
| 24 Dec 2026 | Made-up data only for building screens and for one labelled preview that is off by default. Never for training, testing or any accuracy figure | Results must be real |
| 24 Dec 2026 | No web scraping | Airbnb's terms forbid it, and it cannot show past bookings |
| 24 Dec 2026 | Amounts stay in US dollars until the data rules are applied. The app shows euros | AirROI measures in dollars |
| 24 Dec 2026 | If the full Tirana data arrives, it replaces the sample through `data/sources.json`. After the final test the data does not change | The swap needs no new code |
| 25 Dec 2026 | A flat's row and its 12 months come from one source, never joined. Tirana: Kaggle where it has 12 months, otherwise the city file. Other cities for training: Kaggle. Replaces "keep the newest version" in task 9 | Kaggle and the city files disagree on the months they share, above all on money. Kaggle covers the same months as the training data |
| 25 Dec 2026 | The price to predict is calendar revenue of the 12 months divided by booked nights, not `ttm_avg_rate` | `ttm_avg_rate` very likely includes nights nobody booked, so price times nights misses revenue |
| 25 Dec 2026 | Nights are booked nights as a share of all days, not `ttm_adjusted_occupancy`. Flats blocked for much of the year are filtered out, with the limit chosen in task 8 | Blocked days are most likely counted as vacant, and the calendar cannot separate them |
| 25 Dec 2026 | Yearly income is the sum of calendar revenue, not `ttm_revenue` | The two differ. The calendar sum agrees with the price and the nights |
