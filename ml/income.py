"""Combine price and nights into a yearly income range. Likely is rate times nights times 365. Low and high
come from paired price and nights errors of the same tuning flats, not from multiplying the two lows.

Input: a flat's predicted rate and nights, and the held-back errors of the tuning half.
Output: low, likely and high yearly income.
"""
