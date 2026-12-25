"""Build every candidate model, Ridge, Random Forest and HistGradientBoosting, with one shared pipeline
builder, so that all get the same preparation.

Input: a model name, its settings and the list of inputs.
Output: an unfitted pipeline.
"""
