# Task 11: place the rent zones (26 December 2026)

`data/reference/rent_zones.csv` now has a centre for 49 zones. `docs/zone-check.md` lists how each was found.
The matching was a one-off script outside the repository, because the task names no script.

## Choices

- Neighbourhoods without a place point get the middle (median) of the bus stops and named places that carry
  the name. Agreed with the team before the CSV was changed.
- Another name for the same place is used only twice: "Liqeni Artificial" is "Liqeni i Tiranës", "Qendër" is the
  city's place point. Both are marked low.
- "Inside Tirana" for a street is the administrative area "Tiranë" in the file. It only matters for Rruga e
  Elbasanit, which leaves it by 1.6 km.
- Empty: 21 Dhjetori, Zogu i Zi, Ish Dogana, Ish Parku, and Periferi on purpose.

## What I learned

- The place layers hold municipal units and village hamlets, almost no neighbourhoods. The plan's "place names"
  are mostly bus stop, shop and school names.
- One name can be far apart: "Misto Mame" (4 km), "Blloku" (3 km), "Burgu" and the prison hospital (1.8 km).
- A name search over the whole country finds other cities: the only "Zogu i Zi" is a shop far south of Tirana.
- The repository stores the CSV with LF line ends (`.gitattributes`), a working copy can have CRLF. The test
  that compares it with the old table accepts both.

## To check

- The nine low zones first, then the four empty ones (task 12).
- Task 13 takes the nearest zone, so an empty zone gives its flats the rent of a neighbour.
- The "only lat and lng changed" test holds a checksum of the other columns. If a rent or a name is changed on
  purpose, the checksum must be changed with it.
