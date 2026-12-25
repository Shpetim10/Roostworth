# Task 2: put the data in place (25 December 2026)

Done. Every folder in `downloads/` holds its files.

## What is in `downloads/`

| Folder | Files | Listings | Also in Kaggle |
| --- | --- | --- | --- |
| `kaggle/` | `listings.parquet`, `past_rates.parquet` | 95,882 different ids (95,898 rows) | |
| `airroi/tirana/` | `listings.parquet`, `past_rates.parquet`, `past_rates.csv` | 100 | 88 |
| `airroi/belgrade/` | `listings.parquet`, `past_rates.parquet` | 100 | 62 |
| `airroi/novi-sad/` | `listings.parquet`, `past_rates.parquet` | 100 | 76 |
| `airroi/sofia/` | `listings.parquet`, `past_rates.parquet` | 100 | 45 |
| `airroi/skopje/` | `listings.parquet`, `past_rates.parquet` | 100 | 93 |
| `osm/` | `albania.gpkg`, `README` (OpenStreetMap data of 22 December 2026) | | |

All five AirROI calendars cover December 2025 to November 2026. The coordinates of each listings file match its city.

## Changes to the original files

- The AirROI files were renamed from their `part-...snappy.parquet` names, so that they match `data/sources.json`.
- The Tirana calendar was downloaded as CSV only. `past_rates.parquet` was made from it, with the column types of the Kaggle calendar. The values were compared and are the same (1,179 rows).
- `albania.gpkg` is the already unpacked GeoPackage. The zip from Geofabrik was not on the laptop.

## Seen while counting (for tasks 4 and 5)

- Tirana: 299 Kaggle listings and 100 AirROI listings are inside the city box. 88 are in both, so there are 311 different flats.
- AirROI flats with 12 calendar months: Tirana 97, Belgrade 92, Novi Sad 96, Sofia 98, Skopje 100.
- Kaggle calendar: February 2025 to January 2026.
- Kaggle has only a sample of each city, about 300 listings at most. By city name: Tirana 301, Belgrade 301, Novi Sad 173, Sofia 302, Skopje 238.
- 1,975 Kaggle listing rows have no usable position. Some hold text such as `true` in the coordinates, which looks like shifted columns. Latitude, longitude and ids are stored as text.
