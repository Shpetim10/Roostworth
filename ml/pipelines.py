"""Build the price and nights models with one shared pipeline builder. The nights model takes the
price and the price ratio. It is tested with the ratio set to 1, because a new flat has no real price yet.

Input: the training flats.
Output: fitted pipelines saved in models/.
"""
