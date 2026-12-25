# Task 8: decide units and periods (25 December 2026)

The five decisions are in `docs/decisions.md`, the euro rate in `data/reference/currency.json`. No data or model code changed.

## Tried and learned

- The main numbers of `docs/units.md` for price, nights, the factor and the sample were calculated again from `data/raw/` and match. The ECB average was downloaded again and matches.
- **The factor must wait for the split.** 1.12 was measured on all 87 Tirana flats found in both sources, so it has seen flats of the future test half. On the 74 of them that pass the filters of task 9 it is also 1.12.
- **The price filter of 5 to 500 euros does not depend on the factor.** Tirana prices run from 21 to 348 euros without it and from 23 to 390 with it.
- `currency.json` had an empty field `usd_per_eur`. It is now `eur_per_usd`, the direction we use. No code read the old name.

## Still open

- Whether prices are before or after discounts, Airbnb's fee and taxes. The app must not claim either.
- `docs/data.md` still calls the money units and `ttm_avg_rate` unchecked.

## Also changed

- `docs/plan.md`: task 9 saves prices without the factor, task 14 measures and applies it.
- `data/reference/market_report.json`: a note that `nights_share` is a share of open nights. Ours is a share of all days, so the two must not be compared.
