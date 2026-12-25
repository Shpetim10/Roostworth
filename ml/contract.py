"""Check columns, units and ranges with pandera, and keep one row per flat, from its newest version. Older
Tirana prices are brought to November 2026 with the agreed factor. Keep entire homes with 12 calendar
months and no missing target. Drop Tirana prices outside the limits, flats around Tirana but outside the
city box, and in other cities the cheapest and dearest 1% and cities with fewer than 100 flats.

Input: the tables in data/raw/.
Output: data/processed/flats.parquet and the counted filters in data/processed/filters.json, otherwise an
error naming what failed. Also downloads/check_20.csv, 20 flats to check by eye.
"""
