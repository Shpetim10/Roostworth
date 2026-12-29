# Task 42: live predictions for the map (29 December 2026)

`/predict-grid` is real. It predicts the flat at the centre of all 67 hexagons in one batch, in about 0.08 seconds on the laptop. The map no longer shows example data.

## Where things are

- `ml/hexagons.py` makes two tables, which `train.py` saves and lists in the manifest:
  - `models/hex_table.parquet`: 83 cells with the location inputs at their centre, distance zone, rent level, `evidence` and `uncertain`.
  - `models/dots.parquet`: the rounded positions of our 257 Tirana flats, and nothing else.
- `location_inputs()` in `ml/features.py` makes the inputs of a position, for a pin and for the table.
- `Predictor` in `ml/predict.py` answers both endpoints. The area facts of `/predict` now come from the table.

## Choices

- **83 cells in the table, 67 on the map.** The other 16 touch the edge of the drawn map, but their centre lies outside. A pin can fall into them, so `/predict` needs their facts.
- **The dots have a file of their own,** because the service has to run without the data. They are sorted by position, so the order does not say which flat is which or in which half it is. Several flats share a rounded position: 257 dots lie on 183 points.
- **`typical_rent` is filled in here.** The contract has the field, and task 56 left it to this task. It is the rent of the cluster times the factor of the type, the same as `/rent-estimate` without size or features. For 4 or more bedrooms it is empty, and the map hides the rent.
- **The numbers under the map** (123 flats in Tirana, 68,183 in 361 other cities) come from `models/validation.json`.

## What the live map shows, for the default flat

| | Lowest | Middle | Highest |
| --- | --- | --- | --- |
| Price per night | 39 euros | 43 euros | 49 euros |
| Nights booked | 19% | 20% | 23% |
| Yearly income | 2,664 euros | 3,064 euros | 3,899 euros |

- **The areas differ less than the colours suggest.** The five colours always run from the lowest to the highest hexagon. The range of one hexagon, for example 27 to 71 euros per night, is much wider than the difference between hexagons.
- **52 of 67 hexagons are hatched,** and 28 have no real flat within 1 km. Beyond about 2 km the model has hardly seen a Tirana flat.
- **The low end of the yearly income is 0 euros in every hexagon.** That follows from the paired errors of task 27.

## Checks

- The same flat at the centre of a hexagon gets the same price, nights, income and facts from `/predict` and `/predict-grid`.
- `evidence` is the same as in task 41 for all 83 cells, and the three model files are byte for byte the same.
- The real app was started and the map looked at in the browser, without errors in the console.
- The test half was not opened. Only the positions of its flats were read, as the task says.

## Good to know for later tasks

- The list view of the map says "1 listings within 1 km" where there is one flat. The text was not changed here.
- After new data, `train.py` makes both tables again. If the drawn map moves, the limits of the pin in `api/schemas.py` decide which cells are in them.

## Other files that had to change

- `ml/rent.py`: `typical_rents()`, for many positions at once.
- `train.py` and `ml/trained.py`: the new file. `docs/data.md` describes both tables.
- `tests/test_train.py`: `train.py` now reads places and rent zones, so its test folder has a copy.
- `api/openapi.json` and `web/lib/api-types.ts` were generated again. No field changed.
