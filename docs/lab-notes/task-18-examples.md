# Task 18: create example data (26 December 2026)

`api/examples/` holds one made-up answer per endpoint, plus `model_report.json`. All have `example` set to true. Until an endpoint is real, it checks its input and then always sends its example, whatever the flat.

## Choices

- **One flat everywhere:** the default of the form in task 21 (2 bedrooms, 4 guests, 2 beds, 1 bath, wifi, air conditioning, washer), with the pin on Skanderbeg Square. The map cell there shows the same figures as `/predict`.
- **67 cells, not 60.** Those are all the hexagons with their centre on the drawn map, as the contract asks. Cell, distance zone, rent level and typical rent are worked out from our real tables. Price, nights and income are invented.
- **The 257 dots, 15 similar flats and the quiz flat are invented.** No real flat was used to make them. `evidence` counts the invented dots.
- **Only counts are real:** 123 tuning flats, 134 test flats, 257 dots, 68,183 flats in 361 other cities.
- **The rent is the real formula** for 2+1 in cluster B without size or features: 720 x 1.14 = 820.80 euros. Task 56 can compare with it.
- **`/health` has no example.** It is real already and has no `example` field.
- **The summary text names no profit,** because profit depends on costs the user types.
- **The quiz has one flat,** `number` 1 of `total` 1.

The JSON came from a throwaway script that is not in the repository.

## Other files that had to change

- `api/main.py`: the stubs send the examples instead of 501. The API description lost its 501 answers, so `npm run types` was run again. No field changed.
- `tests/test_api.py`: the test that expected 501 is gone, because that is no longer true. `tests/test_examples.py` now checks every one of these endpoints.

## Good to know for later tasks

- The errors in the example report are invented. Never quote them. The only real scores are in `models/validation.json`.
- When an endpoint becomes real, remove it from `POST_STUBS` in `api/main.py`. Its example can stay for tests.
- With the example, `/rent-estimate` also answers for 4 or more bedrooms. The error `no_estimate` comes with task 56.
- One similar flat has no bedrooms and one no guests, so the screens must handle both.
- `ApiError` still mentions the code `not_built`, which nothing sends any more. The contract is frozen, so it stays.
