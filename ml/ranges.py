"""Predict low, likely and high for rate and nights. Train the 10th and 90th percentile on the other cities,
then widen or narrow them with held-back errors of the tuning half until about 80% of real values fall
inside.

Input: the flats of the other cities, and the tuning half with its folds.
Output: a low and a high value around each prediction, and the coverage in models/validation.json.
"""
