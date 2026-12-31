# Task 49: remove timing bugs (31 December 2026)

All panels of the Simulator now change together, the last figures stay until then, and a failure is marked. The map follows the same rule.

## How it works, to explain aloud

1. When the flat changes, the app waits a quarter of a second, cancels the questions for the older flat and asks for the prediction, the months and the similar flats at the same time.
2. Until all three have answered, every panel keeps the last flat, dimmed to 60%. Then all change at once. So two panels never show different flats as if both were new.
3. If an answer fails, its panel keeps the last figures, every heading in it says "Not updated", and one message offers to try again. The other panels move on.
4. The rule is a small function without any screen, `newestShown()` in `web/lib/newest.ts`. `useSimulator()` and the map use it through `useNewest()`.

## Bugs that were found

- **Asked together, the models were much slower.** `/predict` and `/season` took 0.24 seconds one after the other, but 1.2 at the same time and 6.6 with four flats waiting. Each question used a thread per processor, and the threads waited for each other. Now each answer uses one: 0.11 and 0.5 seconds. One flat alone is also twice as fast. `threadpoolctl` does this. It comes with scikit-learn, so nothing new is installed.
- **The map lost its hexagons after a failure,** and the panel of a hexagon closed during every update. Both stay now.
- **The Simulator cleared everything at every change,** and the rent form lost its size and features with it. Both stay now. The chosen views stay too. Only the stress test starts again with a new flat, as before.
- **"Why €55?" compared the old prediction with the new flat** as soon as old figures may stay. Each answer now remembers its own flat.

## Map and Simulator

A browser test opens a hexagon on the map, presses "Test my flat here" and compares price, nights and profit with their ranges, the number of listings and the typical error, for three flats and with the real models. All are equal. No rounding gets lost, because the address keeps the whole position.

## Real answers against the contract

60 random flats and pins on `/predict`, `/season` and `/similar`, 15 of them also on `/predict-grid` and `/rent-estimate`: no difference. Two errors broke the contract, and the service was fixed:

- A crash sent plain text. It now sends `service_error` in the agreed form, without details.
- Text that is not JSON named a field "1", the position of the mistake. It now names none.

The contract now lists `service_error` and `service_unavailable`, which the app itself already sent. An address that does not exist still answers in the form of FastAPI. The app never asks for one.

## Choices

- **The slowest answer decides when the panels change.** The other way, each panel on its own, would show two flats side by side. After 10 seconds without an answer it counts as failed.
- **At the first flat each panel appears as soon as it can.** There is nothing old to mix with.
- **The months never run ahead of the prediction,** because they divide its yearly income. If only the months fail, their text no longer says that they add up to it.
- **The rent estimate stays as it is.** It only asks when a button is pressed, and an estimate for an older flat disappears, so that it cannot be applied (task 57).

## Checks

- Browser tests with answers that overtake each other and with a service that fails every third time. Every 10 ms the test writes down which flat each panel shows. To see that it notices something, the rule was broken in two ways, and it failed both times. A first version did not notice one of them and was made stricter.
- Whole browser suite: all passed except "keyboard controls work" in `e2e/flat-form.spec.ts`, known from tasks 44, 46 and 48. It fails 7 of 18 times here and 10 of 18 on `main`. The likely cause: the test presses the next key within milliseconds of opening the list, before the installed list component listens. With a pause of 0.3 seconds after opening, no key was lost in 24 tries. The form was not changed.

## Other files that had to change

- `web/playwright.config.ts` starts the real service on port 8100. Before, a question without a prepared answer reached whatever ran on port 8000, on one laptop another program.
- `web/e2e/simulator-results.spec.ts` expected that old values disappear at once. This task asks for the opposite, so the test now checks that they stay, marked, until the new ones arrive.
