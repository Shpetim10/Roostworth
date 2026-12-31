# Task 46: why this price, and upgrades (31 December 2026)

`/simulate` has two new parts below "Airbnb or a tenant": a waterfall chart from the typical Tirana flat to this flat, and a list of missing amenities that go with a higher yearly income.

## Choices

- **"No" in front of an amenity the flat lacks.** The service sends only "free street parking +2.31", also for a flat without it. Shown like that, it would say the opposite. `stepName()` in `web/lib/why-price.ts` compares the step with the flat and writes "No free street parking".
- **The bars do not start at €0.** Most steps are 1 to 5 euros on a price of about 50, which would be a few pixels on a phone. Both prices are therefore thin lines and not bars, and the text below names the scale.
- **The bars are HTML,** like the other bars of the Simulator, not Recharts. Name and amount stand above the bar on a phone and beside it on larger screens.
- **Odd steps are shown as they are** (open point of task 30). Leaving them out would break the sum. A sentence says that most patterns come from other cities and are not causes.
- **The list has two views** (open point of task 31). "You can buy" comes first and leaves out parts of the building, parking and rules, 11 in all, listed in `web/lib/upgrades.ts`. "All missing" shows those too. Each view starts with five. A new prediction goes back to the first view.
- **Order:** first those with a cost, by yearly gain per euro, then the others by yearly gain. A cost of 0 comes first. The list sorts when the user leaves the field, or the field would move away while typing.
- Gains that round to €0 are left out.
- **The costs are not saved.** They survive a change of the flat, but not a reload or a visit to another page. They are never sent.
- The stress test does not change either part. A sentence says so while it is on.

## Checks

- With the real models, the chart ends at the price on the card for three very different flats: 48, 32 and 164 euros. No overflow at 375 pixels, no browser errors.
- Unit tests: the chart ends at the shown price, the names, the order. Browser tests in six sizes and themes: chart, table, sorting, focus while sorting, and costs that stay out of requests and the address.
- Whole browser suite: 411 passed, 3 failed. All 3 are "keyboard controls work" in `e2e/flat-form.spec.ts`, known from task 44. Run 18 times each, it fails 10 times on `main` and 10 times on this branch.

## What looks odd

- **Some gains are hard to believe.** For a flat with four bedrooms, a coffee maker goes with 3,359 euros more a year and a hair dryer with 3,329. For the default flat it is 627 and 809. The gain of the coffee maker comes from the nights model, not from the price: for the default flat it even lowers the price by 0.60 euros. Such items probably mark well-kept flats.

## Other files that had to change

- `web/lib/flat.ts`: the names of the amenities moved here from `flat-amenities.tsx`, because the chart needs them too.
- `web/lib/prediction.ts` now reads `base_rate`, `reasons` and `upgrades`. `web/lib/finance.ts` has `gainPerEuro()`, and `web/lib/format.ts` has `signedEuro()`.
- The contract did not change.
