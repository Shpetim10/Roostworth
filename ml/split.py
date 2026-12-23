"""Set aside 20% of flats once as the test set, taking whole H3 resolution 8 hexagons,
so that flats in one building stay on the same side. Tuning folds are grouped by hexagon too.

Input: the model-ready table.
Output: a saved list of training and test flats.
"""
