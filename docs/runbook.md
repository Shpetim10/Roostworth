# Run book

## The app does not start

To write before the demo.

## The API does not answer

To write before the demo.

## The summary is missing

To write before the demo.

## Demo day

To write before the demo.

## Replacing the sample with the full data

We decided on 27 December to keep the sample (task 24 in `docs/decisions.md`). This is the way if that ever changes. After the final test the data does not change any more: stop if `models/final_test.json` exists.

**Before you start**

1. Put the new Tirana files into the Tirana folder named in `data/sources.json`, and take the old ones out. There must be exactly one listings file and one calendar file.
2. Open `data/sources.json`. Check the file patterns of Tirana, and set `last_month` to the last full month of the new calendar.
3. Delete `data/processed/test_cells.json`. The halves are drawn again, and with the old file a flat of the new test half could get into `downloads/check_20.csv`.
4. Move the old `downloads/check_20.csv` away. Some of its flats can be in the new test half, so nobody should open it again.

**Run these from the root, in this order.** If one stops with an error, solve that before the next.

```bash
python -m ml.load
python -m ml.contract
python -m ml.features
python -m ml.split
python -m ml.baseline
python tune.py
python -m ml.tirana
python -m ml.ranges
python -m ml.income
python -m ml.season
python -m ml.clusters
python -m ml.suspicious
python train.py
```

- `ml.tirana` must come after `tune.py`, because `tune.py` removes the Tirana settings from `ml/best_params.json`. Without them `train.py` stops and says so.
- `ml.contract` says that `check_20.csv` was not written. That is right, because the halves do not exist yet. For a new list, run `python -m ml.contract` once more after `ml.split`.
- `tune.py` takes longest, about 9 minutes with the sample. `train.py` takes less than a minute.
- `train.py` saves nothing if its ranges differ from those in `models/validation.json`. Then run `ml.ranges` and `ml.income` again. The same goes for the months and `ml.season`, and for the market groups and `ml.clusters`.

**Afterwards**

- **New scores mean deciding task 39 again.** Compare them with the pass marks of task 19 and write the decision in `docs/decisions.md`. If another version of the nights wins, `NIGHTS_VERSION` in `ml/income.py` changes, and `train.py` has to learn to save it. The same if the model of the season beats the average month of Tirana: `train.py` then stops and says so.
- **Look at the flagged flats.** With the sample `ml.suspicious` finds none. If it finds some now, do task 55: open the flats in `downloads/check_suspicious.csv` and count how many look blocked.
- **New market groups need names again.** If `ml.clusters` recommends another number of groups, `train.py` stops. If the groups change but not their number, check that the names and descriptions in `ml/clusters.py` are still true (task 52).
- Commit `data/sources.json`, the changed files in `data/`, `ml/` and `models/` together, so that models, scores and data fit each other. Nothing from `downloads/`.
- Start the app again. It loads the models only once, at the start.
