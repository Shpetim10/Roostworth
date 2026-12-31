# Task 48: income over the year (31 December 2026)

`/season` now answers from the saved models, and `/simulate` shows the twelve months between "Airbnb or a tenant" and "Why this price": a line with a shaded range, a switch for income, nights and price, a table, and one sentence comparing summer and winter.

## How it works, to explain aloud

1. `Predictor.season()` in `ml/predict.py` works out the likely yearly price and nights exactly as `/predict` does.
2. `SeasonModel` from task 47 divides them into months and adds the ranges. Nothing is trained or scaled again in the app.
3. So the likely months add up to the yearly income on the card. A test checks this within one euro for four very different flats.

## Choices

- **The section starts with income,** because that is the title of the task. The sentence about summer and winter always speaks of income: the contract has no nights or price per season.
- **The vertical axis starts at 0** in all three views, so the season does not look stronger than it is.
- **The low end is often €0** (task 47). A sentence below the chart explains it, and appears only if a month can really stay empty.
- **Another sentence says that the season is the average of Tirana,** from one year, and not that of this flat. February changed a lot between two years (task 47).
- The stress test does not change this part. A sentence says so while it is on.
- The section asks for its own answer once the prediction is there. If that fails, the yearly figures stay and the months can be loaded again.

## Checks

- With the real models, the default flat at 41.327, 19.819 has its lowest month in January (€169) and its highest in August (€472). Summer brings €1,365 (€83 to €3,105), winter €646 (€0 to €2,147).
- Browser tests in six sizes and themes: chart, table, switch, the sum against the card, failure and retry, and no money in the request.
- Whole browser suite: all passed except "keyboard controls work" in `e2e/flat-form.spec.ts`, which fails now and then and is known from tasks 44 and 46.

## What failed

- Recharts gives its drawing the role of an image of its own. Screen readers would have met two images, so the inner one is hidden and the outer one carries the summary.
- `e2e/rent-estimate.spec.ts` counts browser errors and failed, because `/simulate` now asks for `/season` too. It gets the example file, as it does for `/similar`.
- Running the whole browser suite writes the screenshots of all older tasks again. They were put back.

## Good to know for later tasks

- **Task 49:** the months are asked for after the prediction, not at the same time, and are cleared with it when the flat changes. The chosen view goes back to income then.
- **Task 68:** the card can use `winter_income` and `summer_income` of `/season`.

## Other files that had to change

- `tests/test_rent.py` checked that `/season` still sends its example. It now checks `/segment`, which is still an example.
- `tests/test_examples.py` still checks the example file of `/season`.
- `api/openapi.json` and `web/lib/api-types.ts` were generated again. No field changed.
