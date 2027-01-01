# The ten worst errors

The ten flats of the final test where our predicted price was furthest off, in percent of the real price. They are in the same order as in `models/final_test.json`. All prices are in euros per night, without the cleaning fee, and the range is the one the app would have shown.

"We learned from" means the 123 Tirana flats of the tuning half. The test flats were never among them. The baseline is our simple rule: the middle price of the flats with the same bedrooms in the same distance zone, or in all of Tirana if there are too few.

A longer analysis of each flat, with what is fact and what is a guess, is in [failures-analysis.md](failures-analysis.md).

| | Flat | Real | Predicted (range) | Why the model was wrong |
| --- | --- | --- | --- | --- |
| 1 | 3 bedrooms, 8 guests, edge | 39 | 105 (64 to 160) | Its size alone more than doubles the predicted price. We learned from only five three-bedroom flats, one of them at the edge, and all five cost more than this one. |
| 2 | 3 bedrooms, 9 guests, centre | 47 | 93 (59 to 147) | Size again: it almost doubles the predicted price. The same five three-bedroom flats all cost more than this one too. |
| 3 | 2 bedrooms, 5 guests, centre | 43 | 76 (49 to 115) | A second bath and a dishwasher raised the prediction, but 28 of the 33 two-bedroom flats we learned from cost more. It was booked 67% of the year, so the host may keep the price low on purpose. |
| 4 | 1 bedroom, 4 guests, edge | 24 | 40 (28 to 60) | It is cheaper than all 123 flats we learned from, so the model had never seen such a low price in Tirana. |
| 5 | 1 bedroom, 3 guests, edge | 23 | 38 (27 to 58) | The same as number 4: cheaper than all 123 flats we learned from. The baseline also said €38. |
| 6 | 1 bedroom, 5 guests, centre | 185 | 68 (45 to 104) | The only one we predicted too low. No one-bedroom flat we learned from cost more than €75. It was booked only 14% of the year, and nothing in our data explains its price. |
| 7 | 2 bedrooms, 4 guests, centre | 40 | 63 (43 to 91) | Nothing about it is unusual, so it got a usual price, but 30 of the 33 two-bedroom flats we learned from cost more. It was booked 64% of the year, twice as much as we predicted. |
| 8 | 1 bedroom, 2 guests, centre | 30 | 48 (36 to 72) | 72 of the 79 one-bedroom flats we learned from cost more. The model also adds a little when there is no cleaning fee, a pattern from other cities that does not fit here. |
| 9 | 2 bedrooms, 5 guests, middle | 53 | 84 (49 to 119) | A second bath, a dishwasher and a dryer raised the prediction, but the real price is an ordinary one. The baseline was much closer with €59. This is the only one of the ten inside our range. |
| 10 | 2 bedrooms, 6 guests, centre | 47 | 73 (49 to 104) | Room for six guests raised the prediction by about a quarter, but 27 of the 33 two-bedroom flats we learned from cost more. The low price did not fill it: it was booked 15% of the year. |

## What they have in common

- **The model knows the size of a flat, but not how good it is.** It sees rooms, guests, amenities and location. It does not see the square metres, the condition, the furniture, the floor or the view. We left out reviews and ratings on purpose, because a new flat has none.
- **Large flats are our thinnest evidence.** Only 7 of the 123 flats we learned from have three bedrooms or more. What a large flat costs comes mostly from other cities.
- **The edge is the weak spot.** 3 of the 14 test flats at the edge are in this list, against 1 of 35 in the middle and 6 of 85 in the centre. Number 1 alone lifts the average error at the edge from about 35% to 44.6%. Even without it, the edge is the worst zone.
- **Nine of the ten were predicted too high, partly because we count in percent.** A prediction that is too low can never be more than 100% off, one that is too high can. Over all 134 test flats it is more even: 20 real prices fell below our range and 14 above it.
- **Seven of those nine were booked more than we predicted.** This would fit hosts who ask for little to fill the calendar. It is a guess, our data cannot prove it.

## What we cannot say

These reasons show what the model did and how unusual each price is. They do not prove why a host asks for that price. We did not look at the listings themselves.
