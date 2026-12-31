# Task 47: build the season model (31 December 2026)

`python -m ml.season` compares a season model with the average month of Tirana and saves the scores (half a minute). `train.py` now also saves `models/season.joblib`.

**In one sentence:** the model does not beat the average month, so every flat gets the same pattern, and only its level differs.

## How it works, to explain aloud

1. Each month is a multiple of the flat's own yearly average. August is 1.28 for nights: 28% more than usual.
2. The pattern is the average of the 123 tuning flats. A flat counts by its booked nights.
3. For a new flat, the pattern is multiplied by its predicted nights and price. A month that would be above 100% is full, and the others take over the rest.
4. The likely months give back the yearly nights and income exactly.
5. The ranges come from 123 tuning flats that were predicted without seeing them: twelve errors per flat, always used together. So winter and summer get a range too.

## Result

The pattern, January first:

| | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Nights | 0.52 | 0.94 | 0.88 | 0.95 | 1.10 | 1.26 | 1.23 | 1.28 | 1.26 | 1.09 | 0.80 | 0.68 |
| Rate | 0.95 | 0.85 | 0.85 | 0.90 | 1.00 | 1.06 | 1.07 | 1.08 | 1.04 | 1.01 | 1.01 | 0.99 |

Average error of a month if the yearly average of the flat is known, on held-back H3 cells:

| | Every month alike | Average month | Model | Gain of the model |
| --- | --- | --- | --- | --- |
| Nights, points | 17.47 | 16.10 | 16.06 | 0.04 (-0.03 to 0.12) |
| Rate, percent | 9.74 | 8.64 | 8.50 | 0.14 (-0.15 to 0.33) |

- **Why the model does not help:** in the six city-break cities, once the average month of a city is known, no model makes the nights better (15.28 points without a model, 15.29 to 15.41 with one). For the rate it helps a little (8.93% to 8.78%).
- **Even the pattern explains little.** One flat's month is still 16 points off on average. The calendar of a single flat is mostly chance.
- **The ranges hold for nights (83%) and income (82%).** For the rate it is 76%, and only 69% in January and 67.5% in December. For winter income it is 74%, for summer 80.5%.

## INSTAT

INSTAT's nights spent in all of Albania, for the same 12 months, are in `data/reference/instat_nights.json`. The order of the months agrees (rank correlation 0.92). The height of the summer does not: June to August hold 55% of Albania's nights and 32% of Tirana's. That fits, because Albania includes the coast.

The table has no download address that works without its form, so the form was filled in once, by a script. The December 2025 value was checked against the published bulletin.

## Something to doubt: February

January (0.52) and February (0.94) lie far apart in our pattern, but are equal in INSTAT. January 2026 is the last month of the Kaggle calendar and is too low there in other cities (0.21 against 0.28 for the same flats in the later city files). So we compared the same 29 tuning flats in both files:

- Their January 2026 is the same in both (0.22 and 0.21). So Tirana's January does not look cut short, on a small sample.
- Their February was 0.38 in 2025 and 0.22 in 2026. **So February changes with the year, and our pattern holds only one year.**
- The seasons stay: winter has 17.6% of the nights in the first year and 16.5% in the second, summer 31.7% and 32.7%.

So trust the seasons more than a single month. These numbers were worked out once and are not saved.

## What failed

- A flat predicted at zero nights had no price in any month, because the average over no nights does not exist. A test found it. Every day then counts the same.
- Ridge is not among the models. It adds up its inputs, so it moves the season of every flat in the same way, and the correction for Tirana takes that away again.
- The notebook first wanted to start with a kernel of another project on this computer. `JUPYTER_PREFER_ENV_PATH=1` uses the one of `.venv`.

## Good to know for later tasks

- **Task 48:** `SeasonModel.predict(rate, nights)` in `ml/trained.py` takes the likely yearly rate and nights and answers in the currency of the rate. Its keys are `nights`, `rate`, `income` and `seasons` (winter and summer), each with `low`, `likely` and `high`. `Predictor` checks the file at the start, but does not load it yet.
- **Task 48:** for the default flat the low end of every month is 0 nights and 0 euros, because a quarter of all real months had no booking. For a line with a shaded range that is right, but it needs a sentence. Its likely income runs from 186 euros in January to 520 in August.
- **Task 50:** `load_months()` gives the real months of any flats, one row per flat. The details of a flat say little about its season, so stable groups by rhythm may be hard to find.
- **Full data:** if the model ever wins, `train.py` stops and says so, because it can only save the average month.

## Other files that had to change

- `ml/contract.py`: the last 12 months of a source are now a function of their own, `last_months()`. `ml/europe.py`: `fit_model()` accepts other weights. Neither changes a result.
- `docs/runbook.md`: `ml.season` comes after `ml.income` and before `train.py`.
- `tests/test_train.py` writes a made-up calendar too, and unpacks four saved files instead of three.
