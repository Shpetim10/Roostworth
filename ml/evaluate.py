"""Score the four versions once on the test half, with 95% intervals from resampled H3 cells. Only this final
test script may open the test half. A dry run uses a tuning fold in its place. The test reports, it does
not choose.

Input: the fitted models and the test half.
Output: models/final_test.json, models/model_report.json and data/processed/quiz.json.
"""
