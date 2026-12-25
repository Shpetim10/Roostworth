"""Describe each flat. For every city: rooms, guests, beds, baths, amenities and the distance to the centre.
For Tirana only: the H3 resolution 8 cell, places within 500 m, the distance zone (centre, middle or edge)
and zone_rent_level. The cell and the city name are for grouping only, never model inputs.

Input: data/processed/flats.parquet, the places in data/map/ and the rent zones.
Output: a model-ready table in data/processed/ and the input lists in ml/feature_list.json.
"""
