# Task 7: check what the numbers mean (25 December 2026)

The results are in `docs/units.md`. No code and no data changed.

## Tried and learned

- **First idea, wrong:** local prices are the base and dollars are converted. Turning the native columns into euros made the two sources agree within about 1%, which looked like proof. But Kaggle's rate is frozen from June 2025, and when the euro moved by 4% in a month, the usual price stayed the same in dollars. Dollars are the base.
- **The gap between `ttm_revenue` and the calendar is cleaning fees.** It is exactly 0 for flats without a fee and a whole number of fees for the others. This answers question 1 for AirROI in the note of task 5.
- **Kaggle's `ttm_adjusted_occupancy` is 0 when nothing is blocked.** This explains the 69% in the note of task 5.
- **The market's 40% leaves out blocked days.** Compared with our share of all days, the sample would look worse than it is.
- Factor and exchange rate belong together: 1.12 for dollars, 1.09 for euros made with the native rates.

## Still open

- Why the city files are 3% to 4% above Kaggle for the same flat and month. A question for AirROI.
- Whether November 2026 is incomplete in the city files, as January 2026 is in Kaggle.
- Whether AirROI leaves out flats with fewer than 10 booked nights.

## For the next tasks

- Task 9 applies the factor before task 14 makes the halves. See "Keeping the test fair" in `docs/units.md`.
- `docs/data.md` still says that task 7 has to check the units. It can be updated once task 8 has decided.
- The scripts of the checks are not in the repository, because the task was to build nothing.
