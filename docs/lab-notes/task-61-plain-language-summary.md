# Task 61: the summary in plain words (1 January 2027)

`/explain` is real. It turns the finished numbers of one flat into three or four sentences, in English or Albanian. `gpt-oss-120b` at Groq chooses the words. If its text does not pass our check, the owner gets our own standard text.

## How it works, to explain aloud

1. The app sends finished numbers only. The service refuses anything else, such as a pin or an address.
2. Python writes each number the way it has to appear: €5,700 in English, 5.700 € in Albanian. It fills our standard text with them.
3. The AI gets these facts and the standard text, and writes a more natural one.
4. Python looks up every number of the answer in the input. One unknown number, and the text is thrown away.
5. Then, and also after 6 seconds, on any error or without a key, the owner gets the standard text. It needs no internet.

A text that passed is kept in memory, so the same question is not asked twice. A failure is not kept. The log has only time, language and source.

## What counts as the same number

- **Rounding:** as on the screen, or more roughly if the step is at most 5% of the number. 10,439 may be 10,400, but not 10,000.
- **Unit:** 52% is not €52. If a unit stands beside a number, it must be the right one.
- **Spelling:** 5,700 and 5.5 in English, 5.700 and 5,5 in Albanian. The other way round is refused.
- **Words:** "twice", "half" or "three months" are refused, because a number in words cannot be looked up.

## What the number check could not see

The plan asks for the numbers only. We read over 100 test texts, and found sentences that were wrong with every number right. So Python also refuses:

| Found in a test text | Refused now |
| --- | --- |
| "Airbnb is the better option", for a flat without a rent to compare | A winner that the app did not decide |
| "Few similar flats in the area", for a flat with many | The warning about few flats, if it is made up. Also if it is missing |
| "do të fitosh", you will earn | A promise or advice |
| "çmimi është about 99 €" | Words of the other language |
| An income without its range | A prediction without its range |

## What we learned about the question to the AI

- **A rule that does not fit the flat makes the AI invent.** We asked every time from which share of nights Airbnb is ahead. For flats without a rent, it then made up "ahead from 46%". Now each flat gets only the points it has.
- **The standard text as a model helped most.** Before that, 5 of 6 texts were refused, and the Albanian was poor.
- **Say what each sentence holds.** Otherwise the AI packs everything into one long sentence.

## The 40 summaries

`python -m api.summary_check` asks for 20 flats in both languages and writes `docs/summary-check.md`. The flats, costs and some rents are invented. Prices and nights come from our saved models, and the money from `web/lib/finance.ts`.

**Today's page was written by the smaller model `gpt-oss-20b`, not by the one in `.env`.** Our 100 questions a day for `gpt-oss-120b` were used up by testing. All 40 passed the check, and it took 8 minutes.

Claude read all 40. No number is used wrongly, no winner is wrong, and nothing is invented. But:

- In 9 texts "a year" is missing after the tenant's profit, right behind the monthly rent. The question to the AI now asks for it. The page was written before that change.
- The Albanian has grammar mistakes, such as "i përparë" for "ahead" and a missing verb in text 5. This needs a native speaker.
- Two English texts show a loss with its minus, but do not call it a loss (13 and 20).

**So this page is a first look, not the final check.** For task 71, make it again with the model the app uses.

## Checks

- Tests use a fake client, and `tests/conftest.py` blocks the network for all tests.
- The standard text passes its own check for 321 inputs in both languages, 300 of them random.
- The check was broken on purpose in eight places. A test failed each time.
- The real service was started with the limit of Groq reached: standard text after 0.3 seconds. With a working model: 0.6 seconds.

## Something to doubt

- **The check does not understand sentences.** "€830 a year" in place of "a month" would pass. That is why people read the 40 summaries (task 71).
- **Groq allows 100 questions a day,** and 8,000 tokens a minute, which is about 6 questions. Testing used up a whole day. On demo day, do not run `api.summary_check`.
- **The Albanian template is a draft by an AI.** The AI follows it, so its mistakes come back in the Albanian summaries.

## Good to know for later tasks

- **Task 70:** `source` says who wrote the text. `winner` must be the one shown above it, because the check relies on it.
- **Task 71:** rewrite `api/templates/sq.txt` first. Then run `python -m api.summary_check` again, and read the new summaries.

## Other files that had to change

- `api/main.py`: `/explain` was the last made-up answer to a request, so the list of these is gone. Only `/quiz` still sends its example.
- `tests/test_examples.py`: the test for that list had nothing left to test. The saved example is still checked.
- `tests/test_rent.py` checked that `/explain` still sends its example. It now checks `/quiz`.
- `README.md`: the service reads `.env` now.
- `api/openapi.json` and `web/lib/api-types.ts` were generated again. Only a description is new.
