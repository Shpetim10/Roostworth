# Task 63: the final test has run (1 January 2027)

`python -m ml.evaluate --final` ran once, on `main`, after the checks in `task-10-and-12-checks.md`. Claude Code typed YES for the team, who had asked for it. Every number is in `models/final_test.json`.

134 flats in 11 cells. In brackets: 95% interval.

| | Price error | Nights error | Income error |
| --- | --- | --- | --- |
| Baseline | 27.3% (25.4 to 31.5) | 20.9 points (18.8 to 23.4) | 4,410 euros (3,804 to 4,989) |
| Tirana only | 26.8% (25.3 to 31.5) | 19.1 points (16.2 to 21.8) | 3,596 euros (2,864 to 4,062) |
| Other cities without tuning | 130.3% (115.8 to 160.0) | 18.7 points (16.7 to 20.8) | 8,034 euros (7,560 to 9,031) |
| **The version in the app** | **25.6% (23.9 to 29.5)** | **18.7 points (16.8 to 20.8)** | **3,563 euros (2,938 to 4,085)** |
| Its gain over the baseline | 1.7 (-0.8 to 4.9) | 2.2 (1.4 to 3.5) | 847 euros (697 to 1,137) |
| Real values inside its range | 74.6% | 82.1% | 85.1% |

## Against the pass marks of task 19

| | Lowest error | Gain over the baseline surely above zero | Range holds for 70 to 90% |
| --- | --- | --- | --- |
| Price | yes | **no** | yes |
| Nights | yes | yes | yes |

- **Price is the weaker result.** On the tuning half it met all three marks, with 21.2%. We expected about 22% here and got 25.6%. In euros its gain is above zero: 1.95 (0.43 to 3.89).
- **Nights did better than on the tuning half,** where they missed the second mark.
- **Against Tirana only, the lead is small** and can be luck, for price in percent, nights and income.
- **The edge is the weak spot:** 44.6% (24.9 to 75.0) from 14 flats. One of them is 170% off.

From now on the models and the data do not change.
