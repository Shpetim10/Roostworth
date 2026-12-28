# Empty fields in the flat form (28 December 2026)

Follow-up to task 30, not a task of the plan. The form now starts with a shortest stay of 1 night and a cleaning fee of 8 euros instead of two empty fields.

## Why

An empty field is filled in by the pipeline with the middle value of the other cities. That moved the price, and the user got a reason about something never entered.

| 123 tuning flats, compared with the price for their real stay and fee | Middle change | Average change, up or down |
| --- | --- | --- |
| Both empty | -7.7% | 8.2% |
| 1 night, 8 euros (chosen) | 0.0% | 5.7% |
| 2 nights, 8 euros | -5.9% | 6.9% |
| 1 night, no fee | +10.1% | 10.6% |

The average error against the real price stays between 20.3% and 21.4% for the first three rows and for the real values. This is a rough comparison, because the correction has seen these flats. So the reason for the change is clarity, not accuracy.

## What we learned

- **Filling in typical values inside the model does not help.** The two inputs would still be among the eight main reasons for most flats, about a value the user never saw.
- **They still appear as reasons now.** But they are about a value on the screen.
- **Someone with no cleaning fee must type 0.** 39% of the tuning flats have none, and it raises the price by about 10%.

## Choices

- **Both values are written under "More details" while it is closed.** Otherwise nobody would see what the price is based on.
- **Clearing a field still means "not given".** The address now says `min_nights=` for that. Without it, a cleared field would jump back to its default.
- **Older addresses and share links without these two fields now get the defaults.** Before, they meant "empty".
- The API contract and the model did not change.
