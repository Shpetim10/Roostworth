# Task 6: cut out the map of Tirana (25 December 2026)

`python -m ml.load` now also writes `data/map/places.parquet` and `roads.geojson`, `water.geojson` and `parks.geojson` in `web/public/map/`. The classes used are listed in `docs/data.md`.

## Counts

Box: longitude 19.772 to 19.862, latitude 41.289 to 41.355.

| Type | Places |
| --- | --- |
| cafe | 618 |
| restaurant | 502 |
| bar or nightclub | 408 |
| bus stop | 411 |
| park | 226 |
| tourist sight | 53 |

Sizes: roads 1.35 MB, water 51 kB, parks 64 kB, places 42 kB. No road type was dropped.

## Choices made before the code

Fast food, memorials and artwork are left out. All `park` areas are kept, also the small unnamed ones.

## What I learned

- One feature per road gives 3.6 MB, much of it repeated text. One feature per road type gives 1.35 MB and keeps every road.
- The zoo holds 19 attractions of its own, mostly animal enclosures. Counted alone they were a third of all tourist sights.
- Parks are stored twice in the file, in the places layers and in the land use layer, with the same ids.
- A `stop` in the traffic layer is not a bus stop. Bus stops are in the transport layer.

## Looks incomplete or odd in OpenStreetMap

- `park` mostly means any green patch: 209 of 227 land use parks have no name, and most are under 0.2 ha. 35 lie in one small area in the north-east and 14 in one in the north-west. A count of parks near a flat (task 13) would mostly count these.
- About one in five cafes has no name (116 of the 592 stored as points).
- Whether cafes are missing, above all outside the centre, cannot be checked from the file.

## To check

- Are 618 cafes and 226 parks believable? (task 6 check)
- Bus stops with one name within 10 m are merged (15). On a narrow street this could join the two directions.
