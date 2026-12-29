# Task 41: live prediction for one flat (29 December 2026)

`/predict` and `/health` are real. The service loads the saved files once at the start, answers in about 0.2 seconds and never trains. `example` is false.

## How it works

- `ml/predict.py` holds the `Predictor`. It turns the flat of the form into the inputs of the models, asks them, and changes dollars into euros. `api/main.py` only passes the request on.
- **The files are checked before they are loaded,** because loading a saved object runs code from the file. A different SHA-256, a missing file or another scikit-learn version stops the start with a sentence that says what to do.
- **Pins outside the drawn map are refused** by the contract, with `pin.lat` or `pin.lng` as the field. That was already so.
- `model_version` is the first 7 characters of the commit in `models/manifest.json`.

## Choices

- **The area facts describe the hexagon, not the pin.** Distance zone, rent level and typical error are taken at the centre of the hexagon, as task 42 does for the map. Price and baseline use the pin itself. So near a border the area can say "middle" although the pin is just inside the centre.
- **The typical errors** are those of the shipped price model in `models/validation.json`: 19.5% centre, 24.1% middle, 24.5% edge, 21.3% overall.

## One part of task 42 is done already

The number of real flats within 1 km (`evidence`) is an area fact, but no file in Git held it. Read from `features.parquet`, the service would not start on a computer without the data, and neither would the tests on GitHub. So `train.py` now also saves `models/hex_table.parquet`, with only the columns `cell` and `evidence`. The counts come from positions alone, in both halves. No price or nights are read. `ml/hexagons.py` makes the table.

The three model files are byte for byte the same as in task 40.

## Checks

- 121 tuning flats, sent as the form sends them, get exactly the rate, nights, income and baseline that the saved models give for the row in the table. The other 2 have no bedrooms and guests, which the form does not accept.
- The first try showed a difference of 5% for one flat. The check had changed its fee from dollars to euros and back, which moved it by 0.000000000000002 dollars, across a split of a tree. Fees in whole or half euros never lie on such a split.
- The real service was started with a damaged `model.joblib`. It stopped with the message.
- The test half was not opened.

## Good to know for later tasks

- **Task 42:** the table has 83 cells, but only 67 have their centre on the drawn map. A pin at the edge can lie in one of the other 16, and `/predict` needs those too. Keep all 83 in the table and send only the 67 to the map. 68 of the 83 have fewer than 10 real flats near, so most of the map will be hatched.
- **Until task 42, map and Simulator do not agree.** The map still shows the example.
- **Task 46:** some upgrades have a negative gain. For the default flat on Skanderbeg Square, free street parking lowers the price by 7 euros. That is a difference between flats, not an effect of the parking.
- **The low end of the yearly income is often 0 euros.** That follows from the paired errors of task 27.
- The speed test does not run on GitHub, because the limit is for our laptops.

## Other files that had to change

- `train.py` and `ml/trained.py`: the new table. The names of the saved files moved to `ml/trained.py`, because the service needs them too.
- `tests/test_rent.py`: one test expected the example from `/predict` and an empty `/health`. It now looks at `/season`, which is still an example.
- `tests/test_examples.py` still checks the example file of `/predict`. `tests/test_train.py` expects the new table in the manifest.
- `api/openapi.json` and `web/lib/api-types.ts` were generated again. No field changed.
