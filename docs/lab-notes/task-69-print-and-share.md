# Task 69: print and share the card (2 January 2027)

`/card` now has two buttons. "Save as PDF" opens the print window, and "Copy link" copies a link that opens the same card in another browser.

## How it works, to explain aloud

1. **Paper.** The dark theme exists on screens only, so paper always gets the light colours: black and burgundy on white. The menu, the buttons and the empty place for the summary are not printed.
2. **One page.** The card has its own A4 page style with smaller letters. The source labels lose their frame.
3. **No address on the paper.** The page has no margin of its own, so Chrome has no room to print the web address and the date. The white edge belongs to the card.
4. **The link** comes from `shareLink` in `web/lib/flat.ts`. Flat and money stand after the `#`, and browsers do not send that part to a server. The text under the button names the amounts that are really in the link.

## The length of the card

At the end of task 68 the longest card was 8% longer than A4.

| Card, in px | On the screen | A4 at that width | On paper | A4 |
| --- | --- | --- | --- | --- |
| Ordinary | 967 | 1086 | 755 | 1123 |
| Longest: all 30 amenities, large amounts, three risks | 1081 | 1086 | 831 | 1123 |
| Longest, with the notice "Example data" | 1133 | 1086 | 867 | 1123 |
| The same, with a long summary | | | 1052 | 1123 |

- Most of the extra length came from labels and words that just missed a line. Some texts are shorter now: "over 100 years", "Predicted prices are…", and the small print at the end.
- Only a card with made-up data can still be longer than A4 on the screen. On paper it fits too.
- The last row is a trial for task 70, with a made-up text of about 650 characters. The summary should fit.

## Choices

- **The link says that a rent is an estimate, and carries its range.** Without that, the card of the other person said "You entered" and had no range for the tenant, so it was not the same card.
- **"Save as PDF" waits until all parts are there.** If the service fails for one part, printing is possible and the paper says "Not available".
- **If the browser does not allow copying,** the link appears in a field. Browsers allow it only on https and on the same computer.

## Checks

- One A4 page from both themes and three screen sizes, with the longest card. The test counts the pages of a real PDF and looks at every colour on it.
- The link, opened in a second browser, gives the same text, also after a reload. No amount is sent or stays in the address.
- We made the letters too large, and let the dark theme reach the paper. The test failed both times, as it should.

## Something to doubt

- **We tested with Chrome only.** Safari and Firefox may add their own margin or the web address.
- **The link opens the app at the address where it was copied.** While the app runs on one laptop (`127.0.0.1`), the link works only on that laptop.
- **The link holds what was entered, not the results.** After a new training, the same link can show other numbers. The card shows its model version.
- **Anyone can change a link,** also the rent and its label "Reference estimate". A printed card proves nothing either.
- On a phone or a small window the card is longer than A4. That is only the screen, the paper is the same.

## Other files that had to change

- `web/app/globals.css`: the paper colours and the page. They also apply when somebody prints another screen.
- `web/app/(app)/layout.tsx`: no top bar and no empty edge on paper.
- `web/components/app/flat-provider.tsx`: reads the origin of the rent from the link. The rule for it moved to `web/lib/flat.ts`, because the saved rent uses it too.
- `web/lib/card.ts`, `web/lib/risks.ts`: the shorter words.
