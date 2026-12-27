# Task 28: show the hexagon map (28 December 2026)

`/map` now draws Tirana with MapLibre: roads, water and parks from `web/public/map/`, the 67 hexagons of `/predict-grid` coloured by likely yearly income, and the flats as dots. The endpoint still sends its example, so the map shows "Example data" and says that colours and dots are made up.

## Where things are

- `web/lib/map.ts`: hexagon shapes, dots and the five colour groups. No drawing, so it is easy to test.
- `web/lib/prediction.ts`: `fetchGrid`, with the same checks on the answer as `fetchPrediction`.
- `web/components/app/hexagon-map.tsx`: MapLibre only.
- `web/components/app/income-map.tsx`: the request, loading, failure, badge and texts.
- `web/components/app/query-provider.tsx`: TanStack Query for all app screens.
- `web/app/globals.css`: `--map-1` to `--map-5`, low to high, for both themes.

## Choices

- **Five groups of equal size**, as task 29 wants for the legend. Equal incomes share a group.
- **While a new answer loads, the old colours stay, dimmed.** After a failure there are no hexagons, only the background and "Try again".
- **Scrolling the page does not zoom the map.** Zooming takes the two buttons, Ctrl or Cmd with the wheel, or two fingers.
- **The dots are called "Real listings" only when `example` is false.** The dots in the example are invented (task 18).
- Hexagons are 85% opaque, so streets stay visible below them. The colours on screen are therefore a little softer than the five values. The legend of task 29 should be compared with the map by eye.

## What I learned

- **TanStack Query waits for the internet by default.** Once the browser reports that it is offline, requests to our own laptop would pause too. `networkMode: "always"` prevents that.
- MapLibre 6 loads its worker from a separate file and cannot find it after bundling. `setWorkerUrl` points to the copy that Next.js serves from our own server.
- MapLibre cannot read CSS variables. The colours are read from the page and set again when the class on `<html>` changes. The map is not rebuilt.
- Next.js keeps a page alive in the background after leaving it, but stops its effects. The map is removed then and drawn again on return, from the saved answer.

## Checks

- Lint, typecheck, build, 128 unit tests, `ruff` and 287 Python tests pass.
- Playwright: 116 of 120 pass, among them all 36 for the map (three sizes, two themes). They cover requests to other servers, the browser reporting offline, failure and retry, a changed flat, privacy of money, theme change and missing WebGL.
- **The other 4 are one older test:** "keyboard controls work" in `e2e/flat-form.spec.ts`. It also fails on `main` without this change, 13 of 18 runs on the same laptop. It seems to press Home before the list of bedrooms is open. It was not changed here.

## Not part of this task

Legend, other layers and hatching (task 29), clicking a hexagon and setting the pin (task 35), live numbers (task 42), and a table as an alternative to the map (task 75).
