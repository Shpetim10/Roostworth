"""Step 1: learn price and nights from the other cities, never from Tirana. Both targets are relative to the
typical value of the same city and source. Folds are whole cities, and every city counts the same.

Input: the flats outside Tirana.
Output: fitted step 1 models, their settings in ml/best_params.json and the scores in models/validation.json.
"""
