# Task 56: long-term rent estimate (26 December 2026)

`ml/rent.py` implements the reference formula and `POST /rent-estimate` now returns real reference
estimates. This is a calculation on published asking rents, not a trained model, a signed rental
contract, or a guarantee of the rent an owner will receive.

## Formula and reference data

Monthly rent is cluster base × apartment type × size adjustment × combined feature adjustment.
All coefficients, typical sizes, adjustment bounds and range percentages are read from
`data/reference/rent_zones.csv` and `data/reference/rent_adjustments.json`. Neither file nor any
zone coordinate was changed.

- The nearest zone centre is found with `km_to_each()` from `ml/zones.py`, using haversine distance.
  Zones without coordinates, including Periferi, are excluded from selection and comparison zone names.
- The starting rent is that zone's `cluster_base_eur`, not its individual `median_rent_eur`.
- Apartment types are the keys of the reference `type_factor` table. An unsupported type has no estimate.
- With floor area, size is the square root of actual area / typical area, bounded by the reference
  limits. Missing area uses the identity factor, 1.
- Selected feature factors are multiplied, then their combined effect is bounded. The answer lists
  each adjustment and, when needed, a final correction for the combined bound. The first step has
  factor 1 and identifies the selected zone, cluster and published asking-rent basis.
- The range applies the reference type's percentage above and below the unrounded estimate. It is
  a reference band, not a statistically calibrated confidence interval.
- The other clusters use the same type, area and features, each with its own reference base and
  names of zones with coordinates.

The estimator reads no listings, calendars, models or locked test data. It runs offline. The API
caches one reference snapshot on the first request; restart the service after replacing the tables.
File paths are anchored to the repository, so the API does not depend on its working directory.

## Existing API contract

No request or response fields were changed in `api/schemas.py`.

- Supported requests return `RentAnswer`, with monthly euro ranges, cluster, calculation steps,
  four comparison clusters and the existing metadata fields.
- `example` is false: the references are real rather than example data.
- `model_version` starts with `rent-reference-` and a content fingerprint of both reference files.
  It identifies the formula's references, not a trained ML model.
- `data_date` is the last day of the latest published month in the reference CSV.
- `4+1 or larger` returns HTTP 422 with the existing `ApiError`: `code="no_estimate"`, `field="type"`
  and an explanation asking for a known monthly rent. `docs/contract.md` already specifies this case,
  so there is no schema conflict and no need to make `RentAnswer.rent` nullable.
- Unknown, duplicate and mutually exclusive features still use `RentRequest` validation and the
  existing `invalid_input` handler. Invalid locations, sizes and extra fields are refused as before.
- The existing rent operation ID is preserved. Other prediction endpoints remain unchanged.
- `npm run types` regenerated `api/openapi.json` and `web/lib/api-types.ts` so the rent route no longer
  advertises HTTP 501 and includes its reference-estimate description. Python 3.14 also renders the
  standard HTTP 422 description as "Unprocessable Content"; schema fields remain unchanged.

## Tests and verification

`tests/test_rent.py` covers the three worked examples (rounded only for comparison):

| Flat | Rounded monthly rent |
| --- | --- |
| 2+1, 90 m², cluster B, own parking, no air conditioning | €903 |
| The same flat in cluster D | €690 |
| 2+1, 80 m², cluster B, good view, no elevator on floor 4 | €834 |

It also checks nearest-zone selection, use of the cluster rather than individual zone rent,
unlocated zones, missing area, both size and feature bounds, all supported type ranges, every feature,
comparison clusters, explanation arithmetic, reference metadata, and loading outside the repository's
working directory. A changed-reference fixture checks that bases, factors, typical sizes, bounds and
percentages are actually loaded from files. HTTP tests check the full response, unsupported types,
invalid inputs, every mutually exclusive feature pair, and preservation of health and prediction stubs.

Verification on 27 December 2026, Windows, Python 3.14.6 and Node 24.11.0:

- `ruff check .` and `ruff format --check .`: passed.
- `pytest`: 169 passed, 1 failed. All 34 new rent tests passed.
- The failure is the existing `test_smallest_road_types_are_dropped_first` in `tests/test_map.py`.
  It also fails when run alone. Both that file and `ml/load.py` are unchanged from HEAD. The map
  writer converts its trailing LF to CRLF on Windows, making the on-disk file one byte larger than
  the text length checked by `fit()`. The test sets the limit from the disk size, so no road is dropped.
  This unrelated map issue remains open; the complete Python suite is not green.
- `npm run types`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`: passed.
  Web tests report 4 passed and 5 existing TODO tests in a skipped file. Build warns about an unrelated
  lockfile outside the repository but finishes successfully.
- No dependency manifests or lockfiles changed. The existing development dependencies were installed
  into `.venv` and `web/node_modules`. README recommends Python 3.12 or 3.13, which is unavailable here.

## Pending integration and manual review

- Task 42 is unfinished: `/predict-grid` is still a stub. Adding `typical_rent` from cluster and type
  only is pending that implementation; this task does not implement or modify grid predictions.
- Task 57 will build the form and show the label "Reference estimate" and the published asking-rent
  limitation. No frontend component was changed here.
- The future comparison interface must keep a user-entered rent ahead of this estimate. The current
  rent request deliberately has no field for a user-entered rent.
- Before a PR, someone who knows Tirana should confirm the zone centres, try familiar properties and
  judge whether the reference rents and bands are reasonable. Zone centres still need the manual
  review described in `docs/zone-check.md`.
- Run the checks on the documented Python version as well; the current machine cannot verify that
  interpreter. The reference coefficients are starting values, not fitted or validated market effects.
