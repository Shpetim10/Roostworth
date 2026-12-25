"""Flag calendars that look blocked by the owner, not booked: almost full with almost no reviews. Compare with
an Isolation Forest, and score again without the flagged flats. No flat is removed from the main data.

Input: the checked flats and their calendars.
Output: the flags, both scores in models/validation.json, and downloads/check_suspicious.csv to check by eye.
"""
