"""Read every source in data/sources.json and write shared tables without personal columns. Keep only the
allowed columns, mark Tirana flats by position, and replace listing ids with our own flat_id. The same
listing in two sources gets the same flat_id. Also cut places, roads, water and parks around Tirana from
OpenStreetMap.

Input: the original files in downloads/, including the map in downloads/osm/.
Output: listings.parquet, calendar.parquet and manifest.json in data/raw/, places in data/map/, three map
layers in web/public/map/, and the id link in downloads/id_map.parquet.
"""
