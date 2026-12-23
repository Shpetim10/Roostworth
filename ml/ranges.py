"""Predict 80% ranges and widen them on held-back training folds until 80% of real values fall inside.

Input: the training flats and their folds.
Output: a low and a high value around each prediction.
"""
