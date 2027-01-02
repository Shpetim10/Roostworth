# Task 68: the Decision Card (2 January 2027)

`/card` shows one page about one flat, to take to a viewing or a bank: the flat and its area, both yearly profits, the difference, break-even nights, payback, up to three risks, the rhythm of the year and the market group.

## How it works, to explain aloud

1. The card uses the same answers as the Simulator. Whoever comes from there sees it at once, without a new request.
2. All money comes from `web/lib/finance.ts`. `web/lib/card.ts` only turns the results into words.
3. `web/lib/risks.ts` holds five fixed rules, the most serious first. The card shows the first three that apply. The limits are those of task 67.
4. The stress test of the Simulator does not change the card. The card always shows the normal prediction.

## Choices

- **Old figures are never shown.** The Simulator keeps the last answer while a new one is on its way. On paper nobody could see that, so the card shows nothing until the answer fits the flat.
- **Missing money is named.** Without a purchase price, costs or rent, the card says what is missing, and that the warnings about money need it.
- **The service decides what "few flats" means,** so that card, map and Simulator always agree. `tests/test_predict.py` tests that limit at 9 and 10 flats. The other limits are tested in `web/lib/risks.test.ts`.
- **Above 100 years, payback says "more than 100 years".** One flat had a payback of 9,716.9 years, and such a number only looks exact.
- **Whole euros.** The Simulator shows cents. A difference on the card can be one euro off, and the card says that it is rounded.

## What failed

- The first card was 15% longer than an A4 page, because every source label had a line of its own. They now stand behind the text.
- "None of our warnings applies" also appeared when no money was entered. That sounded safe, although those rules could not be checked.

## Checks

- Unit tests: every rule exactly at its limit and just beyond it, the order, at most three, and the words.
- Browser tests in six sizes and themes, with the made-up examples: all figures and labels, an estimated rent with its range, three risks, missing money, no location, a failed service, and that no money is sent. Screenshots are in `docs/screenshots/task-68/`.
- By script with the real service: card and Simulator show the same numbers for three flats.

## Something to doubt

- **The tenant wins on nearly every card** (see task 67). That follows from our rent estimates and the costs a user enters.
- **The range of the difference is wide on purpose.** It puts the worst Airbnb year against the best rent, and the other way round. Both at once is unlikely.
- The longest card we tried, with 28 amenities and an estimated rent, is still about 8% longer than A4 at screen size. Task 69 makes the print style.
- "In plain words" is an empty space until task 70.
- A share link does not say that a rent was estimated. Whoever opens it sees "You entered" and no range. Task 69 uses that link and should decide about it.

## Other files that had to change

- `web/components/app/flat-provider.tsx`: an estimated rent is now saved with its range. Before, only the middle value was kept, and the plan wants both profits with ranges.
- `web/lib/finance.ts`: how far apart two profits are, and the helper `likely`, which `rental-comparison.tsx` had for itself.
- `web/components/app/empty-screen.tsx` is deleted. This was the last page that used it.
