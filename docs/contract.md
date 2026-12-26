# The contract between models and app

The app sends a flat, the prediction service answers with numbers. This page says which numbers, screen by screen. The exact fields and limits are in `api/schemas.py`.

**Status: draft.** Task 17 freezes it. After that, removing or changing a field needs both of you.

## Rules for every answer

- Money is in euros. Shares run from 0 to 1, so 0.52 is 52%. Numbers are not rounded, the app does that.
- A predicted price, number of nights or income has three values: low, likely and high.
- Every answer says whether it is example data, which model version made it and how recent the data is.
- Every field is always sent. Empty (`null`) means "not known" or "does not apply".
- Wrong input gets an error that names the field, such as `flat.guests`. A field we do not know is refused, so a purchase price can never slip in.
- Real flats appear without an id, at a position rounded to about 100 m.

## What the app sends

- **Flat:** bedrooms (0 to 6, 0 is a studio), guests (1 to 16), beds (1 to 16), baths (0.5 to 6 in half steps) and 30 amenities. Shortest stay, professional manager and cleaning fee may be empty.
- **Pin:** a position inside the Tirana box.

## What each screen gets

| Screen | Endpoint | Answer |
| --- | --- | --- |
| Simulator: main results | `/predict` | Price, nights and income. Income is price x nights x 365 |
| Simulator: why this price | `/predict` | `base_rate`, a typical Tirana flat, and up to nine steps that add up to the price |
| Simulator: upgrades | `/predict` | For each missing amenity, the change in price and income. It can be negative |
| Simulator: warnings | `/predict` | Facts about the hexagon: distance zone, rent level, real flats within 1 km, whether that is few, and the typical error here and in all of Tirana |
| Simulator: year | `/season` | Nights, price and income for 12 months, for winter (December to February) and for summer (June to August) |
| Simulator: competition | `/segment` | Name, size, typical price, typical stay and description of the group |
| Simulator: similar flats | `/similar` | 15 real flats with real price and nights, from the tuning half only |
| Simulator: rent | `/rent-estimate` | Rent with range, each step of the formula, and the same flat in other parts of Tirana. For 4 or more bedrooms: the error `no_estimate`, with the reason |
| Map | `/predict-grid` | For every hexagon: price, nights, income, typical rent and the same facts as above. Also the dots and the number of flats the models learned from |
| Guess the price | `/quiz` | One real flat with its real price, our prediction and the baseline |
| Summary in words | `/explain` | Three or four sentences, written by AI or from our template. It is sent finished numbers only |
| Accuracy | no endpoint | `ModelReport`, read from `models/model_report.json` |

The Decision Card uses the same answers as the Simulator. All profits are calculated in the app.

**Two names that are easy to mix up:** `baseline_rate` is the simple rule we want to beat. `base_rate` is where the explanation of the price starts.

## Added, because a later screen needs it

Task 16 does not name these fields. Please check them first.

| Field | Needed by |
| --- | --- |
| `learned_from` in the map answer | Task 29: "Predicted from N real listings in Tirana and M in other cities" |
| Typical error in every hexagon | Task 35: panel of a hexagon |
| Typical error in all of Tirana | Task 68: warning when the error here is higher than usual |
| Zone names per rent cluster | Task 58: name the areas where a price is ordinary |
| Number of the flat and size of the quiz | Task 66: no flat comes up twice |
| Shipped version in the report | Tasks 39 and 65: it may not be the tuned one |

## Open questions

1. **Where may a pin stand?** The Tirana box has 224 hexagons, but our map and the nearby places cover only about 67. Outside them the model would count zero cafés, which is wrong. *Suggestion: allow pins and hexagons only on the drawn map.*
2. **Which source label do real figures get?** Similar flats, the typical price of a group and the real price in the quiz fit none of our four labels. *Suggestion: a fifth label, "Real listings".*
3. **Some predicted numbers have no range:** upgrades and the steps of the price. The rule in `CLAUDE.md` asks for one. *Suggestion: allow the exception, because they are differences between two predictions.* The typical rent per hexagon has none either. It is a reference estimate.
4. **What is N in "N real listings in Tirana"?** The contract sends the flats the models learned from, 123 today. The map shows all 257 as dots. *Suggestion: say both.*
5. **The rhythm of a distance zone is missing.** Tasks 53 and 68 show it, but its form is only known after task 52. *Suggestion: add it then. A new field breaks nothing.*
6. **The purchase price can be worked out from the summary request,** because payback years x profit gives it. *Suggestion: accept it. Task 70 tells the user that money figures go to an AI service.*
7. **Are the ten worst flats the worst in euros or in percent?** In euros it will mostly be the dearest flats. *Suggestion: percent.*
8. **Should the form ask for a professional manager?** No tuning flat in Tirana is known to have one, so we cannot check its effect here. *Suggestion: leave it out of the form and send it empty.*
