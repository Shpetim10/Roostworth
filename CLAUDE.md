# Roostworth

Roostworth predicts what one specific flat in Tirana could earn on Airbnb and compares it with a long-term tenant.
Read `docs/decisions.md` and `docs/plan.md` before proposing anything new. Before writing Next.js code, read `web/AGENTS.md`.

## Rules

- Do not add features, packages, endpoints or pages that the task does not name.
- `api/schemas.py` is the contract. After changing it, run `npm run types` in `web/`. Never edit `web/lib/api-types.ts` by hand.
- Inputs the models may never see: reviews, ratings, superhost, guest favourite, last-90-day figures, revenue, host response, any text.
- Tirana flats are divided into a tuning half and a test half. Never open the test half. Only the final test script may.
- No Tirana flat may be part of the other cities. Check positions, not city names.
- Models predict relative to the typical price and nights of a city. Tirana's typical values come from the tuning half only.
- Made-up data lives only in `api/examples/` and `web/public/example/`. Code in `ml/`, `train.py` and `tune.py` never reads it.
- Data sources are listed in `data/sources.json`. Do not write file names or cities into the code.
- Do not scrape websites.
- Money is calculated only in `web/lib/finance.ts`. Rent estimates come only from the API.
- Every number on screen has a unit, a range if it is predicted, and one source label: You entered, Model predicted, App calculated, Reference estimate, Real listings. Only upgrades and the steps that explain a price need no range.
- Use shadcn/ui as installed. Use theme variables in components, never hex colours.
- Everything except the LLM summary must work with the wifi off. No fonts, scripts or map tiles from the internet.
- Never write "guaranteed", "you will earn" or an invented figure in the interface.
- Files in `downloads/` contain host names. Never commit them or copy personal columns out of them.
- Run the checks before saying a task is done. If one fails, say so.

## Commands

- Start both services: `python start.py`. For the demo: `python start.py --demo`
- Python checks, from the root: `ruff check .`, `ruff format --check .`, `pytest`
- Web checks, from `web/`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
