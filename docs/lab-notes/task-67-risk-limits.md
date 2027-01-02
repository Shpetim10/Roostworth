# Task 67: set the risk limits (2 January 2027)

The limits are in `docs/decisions.md`, in the section "Task 67". This note says how we got there. No code changed. Task 68 builds the rules.

## What we did

We treated all 123 tuning flats as if an owner had typed them into the app, and counted how often each limit of the plan would warn. 121 of them have a rent estimate. Nobody gave us real costs or purchase prices, so those are assumptions: yearly costs of 20%, 30% or 40% of the income, and prices from 80,000 to 200,000 euros.

## Result

| Limit in the plan | How often it warns | Decision |
| --- | --- | --- |
| Winter income under half of summer | 100%. It is 47.3% for every flat | Dropped |
| Fewer than 10 real flats nearby | 2% of the flats, but 52 of the 67 hexagons on the map | Kept |
| Nights below break-even | 97% to 100% | Kept, but not together with the next one |
| A difference under 10% | 0% to 8% | Kept, measured against the better option |
| Payback over 30 years | See below | Kept, for the better option |

Payback, with costs of 30% of the income:

| Purchase price | Airbnb over 30 years | The better option over 30 years |
| --- | --- | --- |
| 120,000 euros | 73% | 1% |
| 160,000 euros | 93% | 17% |
| 200,000 euros | 98% | 73% |

## Why

- **Winter is dropped.** Every flat gets the same monthly pattern (task 47), so the warning cannot tell one flat from another. The card shows the usual rhythm of Tirana anyway.
- **Payback counts the better option.** The warning is then about the purchase itself. That a tenant beats Airbnb is already another warning.
- **Fewer warnings that everyone gets.** With costs of 30% and a price of 120,000 euros, the plan's limits give winter, break-even and payback to 88 of 121 flats. With ours, 92 flats get one warning, 25 get two and 4 get three. The one warning is still the same for most: 89 flats only get "Too few nights".

## Something to doubt

- **The tenant wins almost everywhere.** With the estimated rents, Airbnb needs more nights than we predict for 97% to 100% of the flats. So nearly every card will have a warning about nights or a close result. The rents come from published asking rents, and our cost assumptions are not checked. Be ready to explain this in the demo.
- The models learned from these 123 flats, so their predictions fit them a little too well. For counting warnings that matters little.
- 30 years and 10% are judgement, not measurement. 30 years means a return of about 3.3% a year.
- "Larger error here" is true for the whole middle and edge zones, 24% of the flats.

The counts were worked out once with a script outside the project and are not saved.
