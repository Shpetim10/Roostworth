# Task 65: the Accuracy page (1 January 2027)

`/model` shows the result of the final test in plain words. The chart comes first: the price error of the four versions, with their intervals, as bars or as a table.

## How it works, to explain aloud

1. Next.js reads the files when it builds the app and puts the numbers into the page. So the page needs no prediction service and no wifi.
2. `web/lib/report.ts` checks the report and writes the sentences. The headline follows from the numbers: if another version had the smallest error, it would name that one.
3. **After changing one of the files, build again.** `python start.py --demo` always does.

## Choices

- **The headline says "probably works best",** as decided in task 38. Right below it the page says that the lead over the simple rule, 1.7 points (-0.8 to 4.9), can still be luck.
- **The page says that price missed one of its three marks.** The marks and the second comparison of task 38 are only in `models/final_test.json`, so the page reads that file too. The task names only `model_report.json`.
- **The axis starts at zero and is not cut,** although "Other cities, not adapted" (130%) makes the other three look alike. They are alike: 25.6% to 27.3%. The exact values stand beside the bars.
- **A made-up report is refused,** like a missing or damaged one.
- **The reasons are only shown if `docs/failures.md` has exactly the flats 1 to 10 in order,** so a reason never stands at another flat.
- **Suspicious calendars: "0 of 123 look suspicious".** The page says that these errors (21.2%) are not from the final test.

## What failed

- At 768 pixels the whole page scrolled sideways, because its tables were wider than the space beside the menu.
- On phones the column with the lead was cut off. The intervals now take two lines there. A browser test checks both.

## Checks

- Built once without `models/model_report.json`: the page says "Test results unavailable", and the other pages work.
- Browser tests in six sizes and themes: length of bars and intervals, table, missed mark, ten flats, no sideways scrolling, no request to a service or the internet. Screenshots are in `docs/screenshots/task-65/`.
- A unit test compares every row of `docs/failures.md` with the flat in the report.
- Whole browser suite: 514 passed, 2 failed. Both are "keyboard controls work" in `e2e/flat-form.spec.ts`, known since task 44. Repeated 18 times, it failed 8 times with the code of `main` and 9 times with this branch.

## Something to doubt

- **Two screens show two errors.** The Simulator and the map still show the error of the tuning half, 21.2% for Tirana. This page shows 25.6% from the final test. Both are correct, but a visitor who compares them will ask.

## Other files that had to change

- `docs/failures.md`: three prices in the reasons had no euro sign.
- `web/lib/flat.ts`: "3 bedrooms, 8 guests" was written in the table of similar flats. Both screens use it now.
- `web/vitest.config.mts`: tests can now load components, which the test of the missing report needs.
- `docs/contract.md`: the files the page reads.
