# Data dictionary

## data/raw/listings.parquet

One row per source and flat, built by `python -m ml.load`. Count flats by `flat_id`, not by rows: a flat found in two sources has two rows. Nothing is converted or filtered yet. The only values filled in are `country` and `city` of the city files. Any other empty value was empty or absent in the source.

"Kaggle" is `airroi-kaggle-europe`. "City files" are the five AirROI city sources. Period "12 months" means the 12 months before the snapshot: up to January 2026 for Kaggle, up to November 2026 for the city files (snapshot month per source in `data/raw/manifest.json`). Task 7 still has to check what the money and nights columns mean.

| Column | Source | Meaning | Unit | Allowed as model input | Sources | Period |
| --- | --- | --- | --- | --- | --- | --- |
| flat_id | Made by us | Our random id of a flat, the same in every source | text | No | All | |
| source | Made by us | `id` of the source in `data/sources.json` | text | No | All | |
| is_tirana | Made by us | Position is inside latitude 41.27 to 41.38 and longitude 19.72 to 19.90. False without a position | yes/no | No, used to split the data | All | |
| listing_type | AirROI | Kind of property, as Airbnb names it | text | No, see `docs/decisions.md` | All | Snapshot |
| room_type | AirROI | entire_home, private_room, hotel_room or shared_room | text | No, used to filter | All | Snapshot |
| country | AirROI, or `data/sources.json` | Country name | text | No, grouping only | All | Snapshot |
| city | AirROI, or `data/sources.json` | City name, or the market of a city file. Not used to find Tirana | text | No, grouping only | All | Snapshot |
| latitude | AirROI | North-south position | degrees | Only through distances, zones and places | All | Snapshot |
| longitude | AirROI | East-west position | degrees | Only through distances, zones and places | All | Snapshot |
| guests | AirROI | Most guests allowed | people | Yes | All | Snapshot |
| bedrooms | AirROI | Bedrooms | rooms | Yes | All | Snapshot |
| beds | AirROI | Beds | beds | Yes | All | Snapshot |
| baths | AirROI | Bathrooms, halves possible | rooms | Yes | All | Snapshot |
| amenities | AirROI | Amenity names, separated by commas | text | Yes, as yes/no columns | All | Snapshot |
| instant_book | AirROI | Bookable without the host's approval | yes/no | No, too often empty | All, mostly empty in Kaggle | Snapshot |
| professional_management | AirROI | Run by a professional manager | yes/no | Yes | All | Snapshot |
| min_nights | AirROI | Shortest stay allowed | nights | Yes | All | Snapshot |
| exact_location | AirROI | The position is exact, not approximate | yes/no | No | City files | Snapshot |
| currency | AirROI | Currency of the `_native` columns | ISO code | No | All | Snapshot |
| cleaning_fee | AirROI | Cleaning fee per stay | money, currency not checked yet | Yes | All | Snapshot |
| num_reviews | AirROI | Number of reviews | reviews | No, never | All | Snapshot |
| ttm_revenue | AirROI | Revenue | US dollars | No, never | All | 12 months |
| ttm_revenue_native | AirROI | Revenue | `currency` | No, never | All | 12 months |
| ttm_avg_rate | AirROI | Average of the monthly `rate_avg`, weighted by days. Very likely includes nights nobody booked | US dollars | No, and not the target | All | 12 months |
| ttm_avg_rate_native | AirROI | `ttm_avg_rate` in another currency | `currency` | No, and not the target | All | 12 months |
| ttm_occupancy | AirROI | Share of nights booked | 0 to 1 | No | All | 12 months |
| ttm_adjusted_occupancy | AirROI | Share booked, adjusted for blocked nights | 0 to 1 | No | All | 12 months |
| ttm_avg_length_of_stay | AirROI | Average length of a stay | nights | No, unknown for a new flat | City files | 12 months |
| ttm_reserved_days | AirROI | Nights booked | days | No | All | 12 months |
| ttm_blocked_days | AirROI | Nights blocked by the host | days | No | All | 12 months |
| ttm_available_days | AirROI | Days not booked, blocked days most likely included | days | No | All | 12 months |
| ttm_total_days | AirROI | Days covered | days | No | All | 12 months |

## data/raw/calendar.parquet

One row per source, flat and month, built by `python -m ml.load` after the listings. It holds the columns that all six calendar files share. The Kaggle file also has `country`, `state` and `city`, which are left out.

| Source | Months |
| --- | --- |
| Kaggle | February 2025 to January 2026 |
| City files | December 2025 to November 2026 |

December 2025 and January 2026 are in both. A flat found in both has two rows for each of these months, one per source. They often disagree, above all on money. Nothing is averaged or merged.

A month that a source does not have has no row. It is not a month without bookings, which has a row with `reserved_days` 0. Empty values stay empty.

The price to predict is `revenue` of the 12 months divided by `reserved_days`, and the nights are `reserved_days` as a share of all days (see `docs/decisions.md`).

The meanings below are read from the column names and values. **Task 7 still has to check them, and every unit of money.**

| Column | Source | Meaning | Unit | Allowed as model input |
| --- | --- | --- | --- | --- |
| flat_id | Made by us | The same id as in the listings table | text | No |
| source | Made by us | `id` of the source in `data/sources.json` | text | No |
| month | AirROI `date` | First day of the month | date | No |
| reserved_days | AirROI | Days booked | days | No, target |
| vacant_days | AirROI | Days not booked, blocked days most likely included. With `reserved_days` it adds up to the days of the month | days | No |
| occupancy | AirROI | Share of days booked | 0 to 1 | No, target |
| revenue | AirROI | Money earned | money, probably US dollars | No, never. Used to work out the price to predict |
| booked_rate_avg | AirROI | Average price of a booked night. Empty without bookings | money, probably US dollars | No |
| rate_avg | AirROI | Average nightly price, very likely over all days, booked or not | money, probably US dollars | No |
| native_revenue | AirROI | `revenue` in another currency | money, currency not checked yet | No, never |
| native_booked_rate_avg | AirROI | `booked_rate_avg` in another currency | money, currency not checked yet | No |
| native_rate_avg | AirROI | `rate_avg` in another currency | money, currency not checked yet | No |
| booking_lead_time_avg | AirROI | How long before arrival guests book. Often empty | probably days | No, unknown for a new flat |
| length_of_stay_avg | AirROI | Length of a stay. Often empty | probably nights | No, unknown for a new flat |
| min_nights_avg | AirROI | Shortest stay allowed. Sometimes empty | probably nights | No, `min_nights` of the listings is the input |

## Other files

- `data/raw/manifest.json`: per source, the snapshot month, the rows written and the SHA-256 of the downloaded listings file. Under `calendar`: the rows written, the rows without a listing, the first and last month and the SHA-256 of the calendar file.
- `downloads/id_map.parquet`: the link between `listing_id` and `flat_id`. It stays out of Git. Without it, a new run gives every flat a new id, so copy it along with the other downloads.

## data/processed/features.parquet

One row per flat of `flats.parquet`, with the model inputs, built by `python -m ml.features`. It stays out of Git. The prediction service needs it for `/similar` only. `ml/feature_list.json` names the inputs. The other columns (id, source, country, city, position, H3 cell, price, nights and income) are never inputs. A value nobody knows is empty.

| Input | Meaning | Unit | Cities |
| --- | --- | --- | --- |
| bedrooms | As in the listings, but 0 (studio) if empty in a flat for at most 4 guests with at most 1 bath | count | All |
| guests, beds, baths, min_nights | As in the listings | count | All |
| professional_management | Run by a professional manager | 1 or 0 | All |
| cleaning_fee_usd | Cleaning fee per stay | US dollars | All |
| amenity_... | The flat lists this amenity (30 of them) | 1 or 0 | All |
| distance_km | Straight line to the centre: Skanderbeg Square in Tirana, the median position of the flats elsewhere | km | All |
| distance_relative | `distance_km` divided by the median `distance_km` of the city | none | All |
| places_... | Places of this type within 500 m in a straight line | count | Tirana |
| distance_zone | centre under 1 km, middle up to 1.5 km, edge beyond | text | Tirana |
| zone_rent_level | Rent of the nearest zone in `rent_zones.csv`, divided by 660 euros, the median of all zones | none | Tirana |

## Map of Tirana

Built by `python -m ml.load` from OpenStreetMap, after the listings.

- Source: the Geofabrik GeoPackage of Albania, `albania-latest-free.gpkg.zip`, unpacked into `downloads/osm/`
- Date: OpenStreetMap data as of 22 December 2026
- Credit and licence: © OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/)
- Area: the box around all flats with `is_tirana`, plus 1 km on each side. With the listings of 25 December 2026 that is about longitude 19.772 to 19.862 and latitude 41.289 to 41.355
- Measured and simplified in metres (EPSG:32634), saved in longitude and latitude (EPSG:4326)

### data/map/places.parquet

One row per place. No names are saved.

| Column | Meaning | Unit |
| --- | --- | --- |
| type | One of the six types below | text |
| latitude | North-south position. For an area, a point inside it | degrees |
| longitude | East-west position. For an area, a point inside it | degrees |

| type | OpenStreetMap classes (`fclass`) |
| --- | --- |
| cafe | `cafe` |
| restaurant | `restaurant`. `fast_food` is left out |
| bar or nightclub | `bar`, `pub`, `nightclub`, `biergarten` |
| bus stop | `bus_stop`. `bus_station` is left out |
| park | `park` |
| tourist sight | `attraction`, `museum`, `monument`, `castle`, `ruins`, `archaeological`, `viewpoint`, `zoo`, `theme_park`. `memorial` and `artwork` are left out |

Two entries of one type are one place if they have the same name and are within 10 m, or if one is a point inside the other's area and one of them has no name. Attractions inside the zoo are part of the zoo.

### web/public/map/

`roads.geojson`, `water.geojson` and `parks.geojson`, each under 3 MB. The only property is `type`, the OpenStreetMap class. All roads of one type are one feature, and so are all waterways of one type. Shapes are cut to the box and simplified by 3 m. If a file were too large, the smallest road types would be dropped first. None is dropped now.

## Rows left out

The Kaggle listings file has 569 rows that are not listings. A line break inside a title cut a record in two, and the second piece has title text in the id column and its other values in the wrong columns. They are dropped. The first piece of each cut record (504 flats) keeps its id, country and city, and every other value is empty.

No calendar row is left out: each one matches a listing of its own source. 167 Kaggle listings have no calendar.

## Sources

- [AirROI](https://www.airroi.com/), licence CC BY-NC 4.0
- [AirROI Europe dataset on Kaggle](https://www.kaggle.com/datasets/jasonairroi/airbnb-market-data-europe), licence CC BY-NC 4.0
- [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, licence ODbL
- Pragu.al through JavaNews.al

## The two halves of Tirana

Built by `python -m ml.split`. Both files are in Git.

- `data/processed/test_cells.json`: the H3 cells of the test half. Every other Tirana cell belongs to the tuning half.
- `data/processed/price_factor.json`: the factor for older Tirana prices, and the number of tuning flats it was measured on.

`rate_usd` and `income_usd` in `features.parquet` are without the factor. Read flats through `load_other_cities()` and `load_tuning()` in `ml/split.py`, which apply it, and never from the file. `load_test()` is locked.

## Tables for the map

Built by `python train.py`. Both files are in Git and have no ids, prices or nights.

- `models/hex_table.parquet`: one row per H3 cell that touches the drawn map. `distance_km`, `distance_relative`, `places_...`, `distance_zone` and `zone_rent_level` as in `features.parquet`, at the centre of the cell. `evidence` is the number of our Tirana flats within 1 km of the centre, from both halves. `uncertain` is true if that is under 10.
- `models/dots.parquet`: `lat` and `lng` of all our Tirana flats, rounded to 3 decimals (about 100 m) and sorted by position.

## Scores on the tuning half

`models/validation.json` holds one entry per version, for now `baseline`, built by `python -m ml.baseline`. It is in Git. `rate_error_eur`, `rate_error_percent` and `nights_error_points` are average errors, up or down, over all flats, each predicted from the other folds. Nights are in percentage points of a year. `times_one_number` under `price_tirana` is a second comparison, explained in finding 1 of `docs/leak-report.md`. It does not replace the scores.

## Results of the final test

Built by `python -m ml.evaluate --final`, once. `python -m ml.evaluate --dry-run` writes the same three files to `downloads/dry_run/`, with a fold of the tuning half in place of the test half. Those numbers are not results.

- `models/final_test.json`: every score, with the names and units of `models/validation.json` (percent and points). `other_cities_tuned` is the version in the app. While this file exists, the final test does not run again. In Git.
- `models/model_report.json`: the part of it that the Accuracy page shows, in the shape of `ModelReport` in `api/schemas.py` (shares from 0 to 1). In Git.
- `data/processed/quiz.json`: up to 60 test flats for `/quiz`, each with its details, rounded position, real price, predicted price and baseline. Not in Git, because it holds real listings. Share it by hand, like `features.parquet`.

None of them has an id. The ten worst flats have no position either.
