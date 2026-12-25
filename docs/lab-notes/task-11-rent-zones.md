# Task 11: place the rent zones (26 December 2026)

`data/reference/rent_zones.csv` now has a centre for 53 zones, all but Periferi. `docs/zone-check.md` lists how each was found.
The matching was a one-off script outside the repository, because the task names no script.

## Choices

- Neighbourhoods without a place point get the middle (median) of the bus stops and named places that carry
  the name. Agreed with the team before the CSV was changed.
- Where the file has no such name, public sources show which place is meant. The position still comes from the
  file. This was used for Zogu i Zi, 21 Dhjetori, Ish Dogana, Ish Parku, Liqeni Artificial and Qendër.
- "Inside Tirana" for a street is the administrative area "Tiranë" in the file. It only matters for Rruga e
  Elbasanit, which leaves it by 1.6 km.
- Rruga e Kavajës is the one exception to "middle of the street". That point is 58 m from 21 Dhjetori (770 against
  660 euros per month), and task 13 takes the nearest zone. The centre is now the middle of the part between
  Skanderbeg Square and 21 Dhjetori. Agreed with the team.

## What the first try got wrong

The first version left four zones empty and marked nine as low. A second look found:

- Selvia has two bus stops, spelled "Selvija". The first search only knew ë/e variants.
- Ish Parku is the former bus park, not the goods park that was noted as a candidate.
- The middle of the administrative area Farkë was 1.3 km off, near Sauk. The villages and the lake are better.
- Drawing all centres on one street map is the quickest check. It should have been done the first time.

## What I learned

- The place layers hold municipal units and village hamlets, almost no neighbourhoods. The plan's "place names"
  are mostly bus stop, shop and school names.
- One name can be far apart: "Misto Mame" (4 km), "Blloku" (3 km), "Burgu" and the prison hospital (1.8 km).
- A name search over the whole country finds other cities: the only "Zogu i Zi" is a shop far south of Tirana.
- The repository stores the CSV with LF line ends (`.gitattributes`), a working copy can have CRLF. The test
  that compares it with the old table accepts both.

## To check

- Kashar and Liqeni Artificial first (task 12).
- The "only lat and lng changed" test holds a checksum of the other columns. If a rent or a name is changed on
  purpose, the checksum must be changed with it.
