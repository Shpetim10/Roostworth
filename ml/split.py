"""Divide the Tirana flats into a tuning half and a test half, whole H3 cells at a time, so that neighbouring
flats stay together. Of many random divisions, take the one best balanced by distance zone and bedrooms,
without looking at prices or nights. The test half opens only when FINAL_TEST=1 is set.

Input: the model-ready table.
Output: the test cells in data/processed/test_cells.json, and loaders for the other cities, the tuning half
and the test half.
"""
