# The contract between models and app

The app sends a flat, the prediction service answers with numbers. This page says which numbers, screen by screen. The exact fields and limits are in `api/schemas.py`.

**Status: frozen on 26 December 2026.** Removing or changing a field needs both of you. Adding one does not.

## Rules for every answer

- Money is in euros. Shares run from 0 to 1, so 0.52 is 52%. Numbers are not rounded, the app does that.
- A predicted price, number of nights or income has three values: low, likely and high.
- Every answer says whether it is example data, which model version made it and how recent the data is.
- Every field is always sent. Empty (`null`) means "not known" or "does not apply".
- Wrong input gets an error that names the field, such as `flat.guests`. A field we do not know is refused, so a purchase price can never slip in.
- Every other failure has the same form, also a crash of the service (`service_error`) and a service that does not run (`service_unavailable`).
- Real flats appear without an id, at a position rounded to about 100 m.

## What the app sends

- **Flat:** bedrooms (0 to 6, 0 is a studio), guests (1 to 16), beds (1 to 16), baths (0.5 to 6 in half steps) and 30 amenities. Shortest stay and cleaning fee may be empty. Professional manager always is.
- **Pin:** a position on the drawn map of Tirana.

## What each screen gets

| Screen | Endpoint | Answer |
| --- | --- | --- |
| Simulator: main results | `/predict` | Price, nights and income. Income is price x nights x 365 |
| Simulator: why this price | `/predict` | `base_rate`, a typical Tirana flat, and up to nine steps that add up to the price |
| Simulator: upgrades | `/predict` | For each missing amenity, the change in price and income. It can be negative |
| Simulator: warnings | `/predict` | Facts about the hexagon: distance zone, rent level, real flats within 1 km, whether that is few, and the typical error here and in all of Tirana |
| Simulator: year | `/season` | Nights, price and income for 12 months, for winter (December to February) and for summer (June to August). Also the usual rhythm of Tirana |
| Simulator: competition | `/segment` | Name, size, typical price in Tirana, typical stay in all its cities and description of the group. It is sent the price of `/predict` too, so it is asked after it |
| Simulator: similar flats | `/similar` | 15 real flats with real price and nights, from the tuning half only |
| Simulator: rent | `/rent-estimate` | Rent with range, each step of the formula, and the same flat in other parts of Tirana. For 4 or more bedrooms: the error `no_estimate`, with the reason |
| Map | `/predict-grid` | For every hexagon: price, nights, income, typical rent and the same facts as above. Also the dots, the number of flats the models learned from and the usual rhythm of Tirana |
| Guess the price | `/quiz` | One real flat with its real price, our prediction and the baseline. `/quiz?number=7` asks for flat 7, without a number it is any flat. Before the final test: the error `not_built` |
| Summary in words | `/explain` | Three or four sentences, written by AI or from our template. It is sent finished numbers only |
| Accuracy | no endpoint | `ModelReport`, read from `models/model_report.json` when the app is built. Also the pass marks and the second comparison from `models/final_test.json`, and the reasons from `docs/failures.md` |

The Decision Card uses the same answers as the Simulator. All profits are calculated in the app.

**Two names that are easy to mix up:** `baseline_rate` is the simple rule we want to beat. `base_rate` is where the explanation of the price starts.

## Added, because a later screen needs it

Task 16 does not name these fields.

| Field | Needed by |
| --- | --- |
| `learned_from` in the map answer | Task 29: "Predicted from N real listings in Tirana and M in other cities" |
| Typical error in every hexagon | Task 35: panel of a hexagon |
| `usual_summer` in the map and the year: share of booked nights in June to August, with its 95% interval and the share in an even year | Task 53: one sentence in the panel of a hexagon and at the year chart |
| Typical error in all of Tirana | Task 68: warning when the error here is higher than usual |
| Zone names per rent cluster | Task 58: name the areas where a price is ordinary |
| Number of the flat and size of the quiz | Task 66: no flat comes up twice |
| Shipped version in the report | Tasks 39 and 65: it may not be the tuned one |

## Settled on 26 December

1. **Pins and hexagons only on the drawn map,** because beyond it we have no cafés or bus stops to count.
2. **Real figures get a fifth source label, "Real listings":** similar flats, the typical price of a group and the real price in the quiz.
3. **Upgrades and the steps of the price have no range.** They are differences between two predictions. The typical rent per hexagon has none either. It is a reference estimate.
4. **The line under the map says both counts:** the flats the models learned from (123 today) and the flats shown as dots (257).
5. **The rhythm was added in task 53,** as `usual_summer`. It is one number for all of Tirana, not one per distance zone, because task 50 found no clear difference between the zones.
6. **The summary request keeps the payback years,** although payback x profit gives the purchase price. Task 70 tells the user that money figures go to an AI service.
7. **The ten worst flats are the worst in percent,** not in euros. Otherwise the list would mostly hold the dearest flats.
8. **The form does not ask for a professional manager.** The app sends the field empty.
