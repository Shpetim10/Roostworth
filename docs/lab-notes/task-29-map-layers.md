# Task 29: map layers and warnings (28 December 2026)

Four buttons above the map change what the colours show: yearly income, price per night, nights booked and long-term rent. Below the map are a legend, the hatching note and the number of real listings behind the predictions.

## Where things are

- `web/lib/map.ts`: the four layers, the five groups with rounded limits, and the legend in words.
- `web/components/app/hexagon-map.tsx`: the hatching. It is drawn in the browser, no image file.
- `web/components/app/income-map.tsx`: buttons, legend and texts.
- `web/lib/prediction.ts`: also reads price, nights, rent, `uncertain` and `learned_from`.

## Choices

- **The colours follow the rounded limits.** So a hexagon always fits its legend entry. The price is that the groups are not exactly equal: for income 14, 13, 11, 17 and 12 hexagons. Steps: 100 euros for income, 1 euro for price, 1% for nights, 10 euros for rent.
- **The rent has no equal groups.** The example has five different rents for 67 hexagons, one per group of zones. Each gets its own colour and the legend says "about €820". The same happens in any layer with five different values or fewer.
- **No hatching on the rent layer.** The rent comes from published asking rents. Few Airbnb flats nearby do not make it less certain, and no model is guessing.
- **The rent button is hidden while no hexagon has a rent.** If it was active, the map shows income, and goes back to rent when there is one again.
- **Hatching lines** use the text colour on the two lowest colours and the page colour on the others, at 30%. One colour for all was not an option: it disappears at one end of the scale.
- **The line with the counts** names the flats learned from and the dots, as decided in task 16. While `example` is true it says "Our models learn from ..." instead of "Predicted from ...", because the example was not predicted from anything.

## What failed first

My browser test measured the share of red pixels over the whole section. With buttons and legend the section got taller, and six phone tests failed at 17% instead of 20%. The test now looks at the map only, with the same limit.

## Checks

- Lint, typecheck, build, 137 unit tests, `ruff` and 287 Python tests pass.
- Playwright: 131 of 132 pass, among them all 48 for the map (three sizes, two themes).
- **The other one is the older test** "keyboard controls work" in `e2e/flat-form.spec.ts`, which fails now and then, also without this work. See the note of task 28.

## For later tasks

- Task 42 makes the numbers real. Look at the hatching again then: with `uncertain` below 10 flats, the share of hatched hexagons may change.
- Task 59 adds a layer with seven colours of its own, so `groups` and `COLOURS` do not fit it as they are.
