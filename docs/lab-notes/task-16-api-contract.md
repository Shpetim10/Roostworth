# Task 16: write the API contract (26 December 2026)

`api/schemas.py` holds every request and answer, `docs/contract.md` explains them. Its open questions were settled the same day. `npm run types` writes `api/openapi.json` and `web/lib/api-types.ts`.

## Choices

- **`listing_type` is not in the flat,** although the task names it. `docs/decisions.md` (task 13) leaves it out, and `instant_book` too.
- **The lists are written out in the contract,** not read from `ml/feature_list.json` or `rent_adjustments.json`. A frozen contract should not change because another file does. Tests fail if they drift apart. The same goes for the limits of a pin, which follow the drawn map. New data can move the map, and then the limits must change too.
- **The rules between numbers are checked in the schema:** low, likely and high in order, income = price x nights x 365 (within 1 euro), reasons add up to the price (within 1 cent), January to December. An answer that breaks one is an error, not a wrong figure on screen. So the service must not round before it answers.
- **Every field must be sent, also when it is empty.** Then the generated types are the same for sending and receiving, and a forgotten field is noticed.
- **An estimate in the report may lie outside its own 95% interval.** That can happen when cells are drawn again, so only low and high are checked.
- **`/health` and errors carry no `example`.** Health describes the service, and an error has no numbers.

## Other files that had to change

- `api/main.py`: only types that an endpoint mentions reach the app, so the stubs now name theirs. Their answer is still 501 until task 18. `ModelReport` has no endpoint and is added to the description by hand. Wrong input now answers with our `ApiError` instead of FastAPI's own format.
- `tests/test_api.py`: the stub test sent an empty request. That is now refused with 422 before the stub is reached, so the test sends a valid flat. What it checks is the same.

## Good to know for later tasks

- `/similar` and the ten worst flats may have empty bedrooms or guests: 2 tuning flats have no bedrooms and 2 no guests. A quiz flat may not, so task 62 must skip flats that do not fit `Flat`.
- `models/validation.json` has percent and points (25.3), the contract has shares (0.253). Tasks 42 and 62 must divide by 100.
- The cleaning fee is in euros in the contract and in dollars in the model input. Task 41 must convert it with `data/reference/currency.json`.
- `typical_stay` can be empty, because Kaggle rows have no length of stay.
- Low values of the months do not add up to the low value of the year. Only the likely ones do.
