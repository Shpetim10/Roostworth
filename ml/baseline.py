"""Take the median rate and share of nights of flats with the same bedrooms in the same distance zone. With
too few such flats, use the same bedrooms in the whole city. Score it on the tuning half with folds of
whole H3 cells.

Input: the tuning half, and a flat's distance zone and bedrooms.
Output: a baseline rate and share of nights, and the scores in models/validation.json.
"""
