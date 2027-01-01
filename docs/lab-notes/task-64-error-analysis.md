# Task 64: explain the ten worst price errors

1 January 2027. Documentation branch `feature/model-error-analysis`, based on `origin/main` at `bea98c8` (Task 63). A separate worktree preserves the cancelled Task 46 draft without applying or discarding it.

Added [docs/failures-analysis.md](../failures-analysis.md), retaining the ten exported records and their order. The entries separate recorded observations from hypotheses and explicitly leave individual causes uncertain where evidence is insufficient.

## Evidence and verification

- Read `models/final_test.json`, `models/model_report.json`, `models/validation.json` and the Task 63 result, together with the existing units, split, baseline, feature, tuning and evaluation methodology.
- Compared all ten shared record projections with `model_report.json`. Checked ranks, saved percentage errors, cent-rounded euro gaps, directions, amenity counts, room details, minimum stays, cleaning fees, occupancy figures and prediction-range membership against the final export.
- Percentages retain the saved unrounded-evaluation result. In particular, F02 is 99.3%; recomputing from cent-rounded prices can produce 99.2%. No result was corrected or replaced.
- Checked zone boundaries in the existing source: under 1 km, 1-1.5 km inclusive, over 1.5 km from Skanderbeg Square. No location was inferred from anonymous characteristics.
- Source tables (`features.parquet`, `flats.parquet`, raw calendar) are not available locally. Exact distances, nearby-comparable counts, per-case distribution checks and calendar/data-quality confirmation remain unavailable. The report does not claim to have independently verified the private source rows.

## Findings and scope

Nine overestimates and one strong underestimate are consistent with the previously recorded weakness at price extremes. Sparse three-bedroom and edge support is relevant, but is not a proven cause for a particular case. Nine saved price ranges miss the actual rate; the middle-zone case F09 remains inside its range.

Read-only consistency checks and `git diff --check` verify the documentation. No application tests, training, model inference, final evaluation, source-data regeneration or Airbnb access are required or performed. Only this note and `docs/failures.md` are added; model artifacts, evaluation outputs, datasets, splits and application code remain unchanged. No commit, push or merge was performed.
