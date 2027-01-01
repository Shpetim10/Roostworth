# Tasks 10 and 12: checks before the final test (1 January 2027)

The team asked Claude Code to do both checks. **Nothing had to be changed.** Neither check is complete in the way the plan describes it, see "What this does not prove".

## Task 10: the 20 flats

The plan says to open them on Airbnb. That was not done, because we do not let programs read Airbnb (decision of 24 December). The flats were compared with the original files instead.

| Question | Result |
| --- | --- |
| Same position as in the original file | 20 of 20, 0 m apart |
| Pin stands at a building | 20 of 20, at most 27 m from the nearest one on the map |
| Same bedrooms as in the original file | 18 of 18. The other 2 have no bedrooms in the source either |
| Bedrooms in the flat's own text | 3 of the 6 flats with a text name a number, and all 3 agree. One with 1 bedroom calls itself a studio, two name no number |
| Price worked out again from the calendar | 20 of 20, equal to the cent |
| Price in lek | 2,470 to 10,294 lek per night, 94 to 103 lek for each of our euros. So no dollar or lek amount was taken for euros |

None of the 20 is in the test half. The columns for a person in `downloads/check_20.csv` are still empty.

## Task 12: the 53 zone centres

Every zone name was searched again in the OpenStreetMap file. All but one are found within 500 m of their centre. 21 Dhjetori is not in the file, but its centre is 5 m from the crossing of the two streets that define it.

Of the 13 unsure zones only 7 are the nearest zone of any of our 257 flats:

| Zone | Flats | What supports the centre |
| --- | --- | --- |
| Qendër | 19 | 94 m from the car park of Skanderbeg Square |
| Ish Ekspozita | 17 | "Ekspozita Building", 42 m from Bulevardi Gjergj Fishta |
| Ish Fusha e Aviacionit | 2 | Listings name Rruga e Dafinave (60 m). Another street they name, Rruga Simon Gjoni, is 717 m away |
| Ish Parku | 1 | On Rruga Ndre Mjeda, where listings put it |
| Misto Mame | 1 | 464 m from Rruga Besim Alla |
| Astir | 1 | 316 m from Rruga Teodor Keko. Another street that one listing names is 5.9 km away on our map |
| Sauk | 1 | 115 m from the health centre of Sauk |

**A wrong centre would change little.** Each unsure zone was left out in turn, so its flats got the next nearest one. No price of a tuning flat changed by more than 4.1%. Kashar and Liqeni Artificial, the two marked "low", are the nearest zone of none of our flats. They only matter for the rent estimate in the app.

## What this does not prove

- That AirROI's figures are what Airbnb shows. We only know that we use them correctly.
- That someone from Tirana would put every centre in the same place. Nobody who knows the city has looked at them.
