# Data dictionary

## data/raw/listings.parquet

One row per source and flat, built by `python -m ml.load`. Count flats by `flat_id`, not by rows: a flat found in two sources has two rows. Nothing is converted or filtered yet. The only values filled in are `country` and `city` of the city files. Any other empty value was empty or absent in the source.

"Kaggle" is `airroi-kaggle-europe`. "City files" are the five AirROI city sources. Period "12 months" means the 12 months before the snapshot: up to January 2026 for Kaggle, up to November 2026 for the city files (snapshot month per source in `data/raw/manifest.json`). Task 7 still has to check what the money and nights columns mean.

| Column | Source | Meaning | Unit | Allowed as model input | Sources | Period |
| --- | --- | --- | --- | --- | --- | --- |
| flat_id | Made by us | Our random id of a flat, the same in every source | text | No | All | |
| source | Made by us | `id` of the source in `data/sources.json` | text | No | All | |
| is_tirana | Made by us | Position is inside latitude 41.27 to 41.38 and longitude 19.72 to 19.90. False without a position | yes/no | No, used to split the data | All | |
| listing_type | AirROI | Kind of property, as Airbnb names it | text | Yes | All | Snapshot |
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
| instant_book | AirROI | Bookable without the host's approval | yes/no | Yes | All, mostly empty in Kaggle | Snapshot |
| professional_management | AirROI | Run by a professional manager | yes/no | Yes | All | Snapshot |
| min_nights | AirROI | Shortest stay allowed | nights | Yes | All | Snapshot |
| exact_location | AirROI | The position is exact, not approximate | yes/no | No | City files | Snapshot |
| currency | AirROI | Currency of the `_native` columns | ISO code | No | All | Snapshot |
| cleaning_fee | AirROI | Cleaning fee per stay | money, currency not checked yet | Yes | All | Snapshot |
| num_reviews | AirROI | Number of reviews | reviews | No, never | All | Snapshot |
| ttm_revenue | AirROI | Revenue | US dollars | No, never | All | 12 months |
| ttm_revenue_native | AirROI | Revenue | `currency` | No, never | All | 12 months |
| ttm_avg_rate | AirROI | Average nightly rate | US dollars | No, target | All | 12 months |
| ttm_avg_rate_native | AirROI | Average nightly rate | `currency` | No, target | All | 12 months |
| ttm_occupancy | AirROI | Share of nights booked | 0 to 1 | No, target | All | 12 months |
| ttm_adjusted_occupancy | AirROI | Share booked, adjusted for blocked nights | 0 to 1 | No, target | All | 12 months |
| ttm_avg_length_of_stay | AirROI | Average length of a stay | nights | No, unknown for a new flat | City files | 12 months |
| ttm_reserved_days | AirROI | Nights booked | days | No | All | 12 months |
| ttm_blocked_days | AirROI | Nights blocked by the host | days | No | All | 12 months |
| ttm_available_days | AirROI | Nights open for booking | days | No | All | 12 months |
| ttm_total_days | AirROI | Days covered | days | No | All | 12 months |

## Other files

- `data/raw/manifest.json`: per source, the snapshot month, the rows written and the SHA-256 of the downloaded listings file.
- `downloads/id_map.parquet`: the link between `listing_id` and `flat_id`. It stays out of Git. Without it, a new run gives every flat a new id, so copy it along with the other downloads.

## Rows left out

The Kaggle listings file has 569 rows that are not listings. A line break inside a title cut a record in two, and the second piece has title text in the id column and its other values in the wrong columns. They are dropped. The first piece of each cut record (504 flats) keeps its id, country and city, and every other value is empty.

## Sources

- [AirROI](https://www.airroi.com/), licence CC BY-NC 4.0
- [AirROI Europe dataset on Kaggle](https://www.kaggle.com/datasets/jasonairroi/airbnb-market-data-europe), licence CC BY-NC 4.0
- [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, licence ODbL
- Pragu.al through JavaNews.al
