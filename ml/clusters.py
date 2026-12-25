"""Group flats by booking rhythm, from the twelve monthly shares, and by market segment, from what is known
for a new flat. Check that the groups are stable, and fall back to a simple rule if they are not.

Input: monthly shares and flat features of Tirana and similar cities.
Output: a rhythm and a segment for each flat, saved in models/clusters.joblib once the groups are named.
"""
