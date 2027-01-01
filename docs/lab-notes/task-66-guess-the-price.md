# Task 66: Guess the price (1 January 2027)

`/guess` shows a flat that the model never learned from. The player types a price per night and then sees four values: their guess, the model with its range, the simple rule (our baseline) and the real price. A running score follows.

## How it works, to explain aloud

1. The first request to `/quiz` has no number, so the service picks any flat. The answer says how many flats there are, 60 at the moment.
2. After that the page picks a number that was not shown yet and asks for it. So no flat comes up twice. After the last flat the game is over.
3. Whoever is the fewest euros away from the real price wins the round. In a tie everyone who came closest wins it.
4. The average error is the distance as a share of the real price, like on the Accuracy page.
5. The rules are in `web/lib/guess.ts`, the screen is in `web/components/app/guess-game.tsx`.

## Choices

- **Prices are rounded to whole euros first and then compared.** Everyone in the room can check the result from the screen. So the average after 60 rounds can differ a little from the Accuracy page.
- **The player sees everything the model knows about the flat,** also if it has a professional manager. Otherwise the game would not be fair.
- **The map also names Skanderbeg Square.** A pin alone does not say how far from the centre it is.
- **The presentation view is a window over the whole screen.** Its text grows with the screen. Enter shows the price, Enter again shows the next flat, Escape closes it. The score goes on.

## What failed

- In the first presentation view the score lay on top of the "Next flat" button. Our check only asked if the page scrolls, and it did not. The browser test now measures if parts overlap.
- After a change of the window size, such as full screen, the square was outside the map. On phones its name lay under the zoom buttons. The map now frames both places again, and a test checks it.
- Whoever left the page and came back got another flat, and if the map was still loading, the score was there twice. The page threw its flat away while it was hidden. Now it keeps it, and a test leaves the page at the worst moment.

## Checks

- Unit tests: winner, ties, average error, and a game through all 60 numbers without a repeat.
- Browser tests in six sizes and themes: a whole game, start again, wrong input, service not running, leaving and coming back, labels of the sources, presentation view. They use the made-up flat of `api/examples/`, and so do the screenshots in `docs/screenshots/task-66/`, because the real flats must not get into Git.
- By script with the real service: five rounds gave five different flats. On three screen sizes all 60 flats are in view on the map, and the presentation view never scrolls. In 3 flats right beside the square the two names on the map touch.

## Something to doubt

- **The simple rule often wins.** Over the whole test its price error is 27.3%, ours 25.6%. In a game of five rounds it can easily be ahead. Be ready to explain that in class.
- Nobody has looked at it from the back of a classroom yet. On a picture 1.5 m high the prices would be about 13 cm high and normal text about 4.6 cm, measured as font size.
- The game needs `data/processed/quiz.json`, which is not in Git. Check before the demo that it is on the computer you use.

## Other files that had to change

- `web/components/app/similar-map.tsx`: the map of the Simulator can now also show a pin with a landmark. The Simulator looks the same as before.
- `web/lib/map.ts`: the position of Skanderbeg Square, the same as in `ml/features.py`.
