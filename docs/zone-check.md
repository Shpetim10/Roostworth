# Rent zone centres: what to check (task 11)

Positions come from `downloads/osm/albania.gpkg` (OpenStreetMap data of 22 December 2026, © OpenStreetMap contributors, ODbL). No link below was opened while making this list. Open them, correct wrong positions in `data/reference/rent_zones.csv` and change only `lat` and `lng`.

| How sure | Zones |
| --- | --- |
| High | 31 |
| Medium | 9 |
| Low | 9 |
| Empty, to be found | 4 |
| Empty on purpose (Periferi) | 1 |

## How the positions were found

- **Spelling:** ë and e, ç and c, "Rruga e" and "Rruga", "Ish" and capital letters are treated as the same.
- **Street:** the centre of its main carriageway inside the administrative area "Tiranë", moved onto the street. Footways, steps and service roads are left out.
- **Neighbourhood:** the file has no place point for almost all of them. The position is the middle (median) of the bus stops and named places that carry the name, after leaving out far-off ones.
- **High:** the street or place itself, or a bus stop or mapped area that agrees with a second feature.
- **Medium:** one kind of evidence only, or a name spread over a large area.
- **Low:** another name than the zone's, places far apart, or only a building, business or memorial.

## Flags

- **Outside the box** (latitude 41.27 to 41.38, longitude 19.72 to 19.90): Kashar.
- **Less than 150 m apart:** Komuna e Parisit and Stadiumi Dinamo, 148 m. Both have a rent of 720 euros per month, so the nearest-zone rent is the same either way.
- **Same centre:** none.
- **Close, above the limit:** Ish Blloku and Sheshi Willson, 180 m. Their rents differ (770 and 730 euros per month), so check both.

## Zones

| Zone | How it was found | How sure | Link |
| --- | --- | --- | --- |
| Misto Mame | Two places 4 km apart. Used the bus stop, because no school or other feature near it could have lent it the name, so it is probably what the area is called. The other is the school "Misto Mame": [school](https://www.openstreetmap.org/?mlat=41.33731&mlon=19.82588#map=17/41.33731/19.82588) | low | [map](https://www.openstreetmap.org/?mlat=41.31894&mlon=19.78142#map=17/41.31894/19.78142) |
| Sauk | Spread over 3 km. Used the middle of the bus stop "Sauk i Vjetër", the post office, the health centre and the pharmacy. Also in the file: the old village to the west ([Sauk i Vjetër](https://www.openstreetmap.org/?mlat=41.29953&mlon=19.83025#map=17/41.29953/19.83025)) and hamlets further west ([Sinapet](https://www.openstreetmap.org/?mlat=41.29739&mlon=19.81982#map=17/41.29739/19.81982)) | low | [map](https://www.openstreetmap.org/?mlat=41.29968&mlon=19.84594#map=17/41.29968/19.84594) |
| Farkë | Middle of the administrative area "Farkë", which covers 28 km². The villages lie elsewhere in it: [Farkë e Madhe](https://www.openstreetmap.org/?mlat=41.31239&mlon=19.88280#map=17/41.31239/19.88280), [Farkë e Vogël](https://www.openstreetmap.org/?mlat=41.30529&mlon=19.86569#map=17/41.30529/19.86569) | low | [map](https://www.openstreetmap.org/?mlat=41.29957&mlon=19.85591#map=17/41.29957/19.85591) |
| Kashar | Village point "Kashar". **Outside the box** (longitude under 19.72), not moved. The administrative area "Kashar" is much larger and reaches the city: [a point inside it](https://www.openstreetmap.org/?mlat=41.34370&mlon=19.72103#map=17/41.34370/19.72103) | low | [map](https://www.openstreetmap.org/?mlat=41.35202&mlon=19.71917#map=17/41.35202/19.71917) |
| Qendër | Other name: "Qendër" means centre. Used the city's place point "Tiranë", next to Skanderbeg Square. No feature is called "Qendër" alone | low | [map](https://www.openstreetmap.org/?mlat=41.32815&mlon=19.81844#map=17/41.32815/19.81844) |
| Liqeni Artificial | Other name: the lake that the file calls "Liqeni i Tiranës". The point is **in the water**, and flats of this zone are around it | low | [map](https://www.openstreetmap.org/?mlat=41.30964&mlon=19.82139#map=17/41.30964/19.82139) |
| Astir | Halfway between the hotel "Star Hotel - astir" and the footbridge "Ura e Ngushte Astir", which are 750 m apart. No bus stop or area | low | [map](https://www.openstreetmap.org/?mlat=41.33628&mlon=19.77939#map=17/41.33628/19.77939) |
| Ish Ekspozita | Only one building, "Ekspozita Building" | low | [map](https://www.openstreetmap.org/?mlat=41.32311&mlon=19.81145#map=17/41.32311/19.81145) |
| Selvia | Only one memorial, "Selvia" | low | [map](https://www.openstreetmap.org/?mlat=41.33276&mlon=19.82278#map=17/41.33276/19.82278) |
| 21 Dhjetori | Nothing with this name anywhere in the file | empty | none |
| Zogu i Zi | Only a stationery shop of this name, about 70 km south of Tirana | empty | none |
| Ish Dogana | Only the building of today's customs directorate, "Drejtoria e Përgjithshme e Doganave". It may not be the old customs that the zone is named after. Not filled: [candidate](https://www.openstreetmap.org/?mlat=41.33629&mlon=19.79806#map=17/41.33629/19.79806) | empty | none |
| Ish Parku | No clear match. Many parks have "Parku" in their name. The closest is "Ish-Parku i Mallrave" (former goods park), which may be another park. Not filled: [candidate](https://www.openstreetmap.org/?mlat=41.32182&mlon=19.79315#map=17/41.32182/19.79315) | empty | none |
| Ish Blloku | No place point or area. Middle of 7 businesses with "Bllok" in their name, all within 250 m. Left out: the bus stop "Blloku Gintash" (3 km north-west) and the playground "Blloku 1 Maji" (800 m west) | medium | [map](https://www.openstreetmap.org/?mlat=41.32013&mlon=19.81551#map=17/41.32013/19.81551) |
| Shkozë | Middle of 6 features (bus stop, clinic, shop, kindergarten, market, mosque) spread over about 1.5 km. The bus stop is 800 m west of the centre. The hamlet "Kashar (Shkozë)" was left out | medium | [map](https://www.openstreetmap.org/?mlat=41.33435&mlon=19.85755#map=17/41.33435/19.85755) |
| Selitë | Middle of bus stops, clinic, post office and market, spread over about 1 km. The hamlets "Selita e Vogël" were left out | medium | [map](https://www.openstreetmap.org/?mlat=41.31758&mlon=19.79713#map=17/41.31758/19.79713) |
| Kodra e Priftit | Middle of the street "Rruga Kodra E. Priftit". Nothing else has this name | medium | [map](https://www.openstreetmap.org/?mlat=41.33933&mlon=19.85232#map=17/41.33933/19.85232) |
| Ish Fusha e Aviacionit | Bus stops "Fusha Aviacionit" only | medium | [map](https://www.openstreetmap.org/?mlat=41.32993&mlon=19.79766#map=17/41.32993/19.79766) |
| Ish-Frigoriferi | Bus stops "Frigoriferi" only | medium | [map](https://www.openstreetmap.org/?mlat=41.34070&mlon=19.81740#map=17/41.34070/19.81740) |
| Ish Stacioni i Trenit | Bus stops "Stacioni i Trenit" only | medium | [map](https://www.openstreetmap.org/?mlat=41.33588&mlon=19.81590#map=17/41.33588/19.81590) |
| Tregu Elektrik | One bus stop, "Tregu Elektrik" | medium | [map](https://www.openstreetmap.org/?mlat=41.32579&mlon=19.83303#map=17/41.32579/19.83303) |
| Burgu | Bus stops "Burgu". Left out: the prison hospital "Spitali i Burgut", 1.8 km away | medium | [map](https://www.openstreetmap.org/?mlat=41.33657&mlon=19.81206#map=17/41.33657/19.81206) |
| Rruga e Barrikadave | Middle of the street "Rruga e Barrikadave" | high | [map](https://www.openstreetmap.org/?mlat=41.33377&mlon=19.81895#map=17/41.33377/19.81895) |
| Myslym Shyri | Middle of the street "Rruga Myslym Shyri" | high | [map](https://www.openstreetmap.org/?mlat=41.32446&mlon=19.80973#map=17/41.32446/19.80973) |
| Rruga e Kavajës | Middle of the street "Rruga e Kavajës" | high | [map](https://www.openstreetmap.org/?mlat=41.32551&mlon=19.80285#map=17/41.32551/19.80285) |
| Rruga e Durrësit | Middle of the street "Rruga e Durrësit" (1.4 km carry this name) | high | [map](https://www.openstreetmap.org/?mlat=41.33112&mlon=19.80987#map=17/41.33112/19.80987) |
| Rruga e Elbasanit | Middle of the street "Rruga e Elbasanit", cut at the edge of the administrative area "Tiranë" | high | [map](https://www.openstreetmap.org/?mlat=41.31335&mlon=19.83464#map=17/41.31335/19.83464) |
| Rruga e Dibrës | Middle of the street "Rruga e Dibrës". "Rruga Kongresi i Dibrës" and "Rruga Kuvendi i Dibrës" are other streets | high | [map](https://www.openstreetmap.org/?mlat=41.34066&mlon=19.83043#map=17/41.34066/19.83043) |
| Bulevardi Zogu I | Middle of the street "Bulevardi Zogu i Parë" ("I" written out) | high | [map](https://www.openstreetmap.org/?mlat=41.33300&mlon=19.81721#map=17/41.33300/19.81721) |
| Bulevardi i Ri | Middle of the street "Bulevardi i Ri" | high | [map](https://www.openstreetmap.org/?mlat=41.34332&mlon=19.81419#map=17/41.34332/19.81419) |
| Rruga Bardhyl | Middle of the street "Rruga Bardhyl" | high | [map](https://www.openstreetmap.org/?mlat=41.33687&mlon=19.83135#map=17/41.33687/19.83135) |
| Mine Peza | Street, sports ground, memorial and bus stop "Mine Peza" agree | high | [map](https://www.openstreetmap.org/?mlat=41.33287&mlon=19.80888#map=17/41.33287/19.80888) |
| Kopshti Botanik | The garden itself, "Kopshti Botanik i Tiranës" | high | [map](https://www.openstreetmap.org/?mlat=41.30978&mlon=19.80571#map=17/41.30978/19.80571) |
| Kopshti Zoologjik | The zoo park "Parku Zoologjik i Tiranës" and bus stops "Kopshti Zoologjik" | high | [map](https://www.openstreetmap.org/?mlat=41.30727&mlon=19.80945#map=17/41.30727/19.80945) |
| Sheshi Willson | Bus stops "Sheshi Willson", the Wilson memorial and a bar next to them | high | [map](https://www.openstreetmap.org/?mlat=41.31866&mlon=19.81461#map=17/41.31866/19.81461) |
| Liqeni i Thatë | Street, lake and bus stop "Liqeni i Thatë" agree | high | [map](https://www.openstreetmap.org/?mlat=41.30533&mlon=19.81537#map=17/41.30533/19.81537) |
| Komuna e Parisit | Street, sports ground and bus stop. A service road of the same name 6 km north-west was left out | high | [map](https://www.openstreetmap.org/?mlat=41.31883&mlon=19.80846#map=17/41.31883/19.80846) |
| Stadiumi Dinamo | Car park, sports ground and bus stop at the stadium | high | [map](https://www.openstreetmap.org/?mlat=41.31876&mlon=19.81022#map=17/41.31876/19.81022) |
| Kodra e Diellit | Street, residential areas and bus stops "Kodra e Diellit" | high | [map](https://www.openstreetmap.org/?mlat=41.30712&mlon=19.79849#map=17/41.30712/19.79849) |
| Pazari i Ri | The market itself, with bus stops and buildings of the same name | high | [map](https://www.openstreetmap.org/?mlat=41.32984&mlon=19.82434#map=17/41.32984/19.82434) |
| Don Bosko | Street, Don Bosko centre, sports ground and bus stops | high | [map](https://www.openstreetmap.org/?mlat=41.33609&mlon=19.80599#map=17/41.33609/19.80599) |
| Laprakë | Bus stops, pitch and market "Laprakë" | high | [map](https://www.openstreetmap.org/?mlat=41.33841&mlon=19.79341#map=17/41.33841/19.79341) |
| Xhamllik | Bus stops "Xhamlliku" and a bar with the name | high | [map](https://www.openstreetmap.org/?mlat=41.33581&mlon=19.83804#map=17/41.33581/19.83804) |
| Vasil Shanto | Bus stops and school "Vasil Shanto" | high | [map](https://www.openstreetmap.org/?mlat=41.32115&mlon=19.80519#map=17/41.32115/19.80519) |
| Brryli | Square "Sheshi Brryli", bus stops and three businesses | high | [map](https://www.openstreetmap.org/?mlat=41.33101&mlon=19.83440#map=17/41.33101/19.83440) |
| Porcelan | Former porcelain factory "Ish Fabrika e Porcelanit" and a bakery "(Porcelani)". The tile shop "Porcelanosa" was left out | high | [map](https://www.openstreetmap.org/?mlat=41.34330&mlon=19.84680#map=17/41.34330/19.84680) |
| 5 Maji | Street "Rruga 5 Maji" and bus stops | high | [map](https://www.openstreetmap.org/?mlat=41.34280&mlon=19.82525#map=17/41.34280/19.82525) |
| Ali Demi | Street, park, school, sports centre, square and bus stops "Ali Demi" | high | [map](https://www.openstreetmap.org/?mlat=41.32778&mlon=19.83207#map=17/41.32778/19.83207) |
| Fresku | Bus stops, restaurant and optician "Fresku" | high | [map](https://www.openstreetmap.org/?mlat=41.34619&mlon=19.85574#map=17/41.34619/19.85574) |
| Kinostudio | Bus stops, fire station and bar "Kinostudio" | high | [map](https://www.openstreetmap.org/?mlat=41.34697&mlon=19.84631#map=17/41.34697/19.84631) |
| Oxhaku | Bus stop "Oxhaku" and a bakery, 300 m apart | high | [map](https://www.openstreetmap.org/?mlat=41.34073&mlon=19.84219#map=17/41.34073/19.84219) |
| Qyteti Studenti | The mapped university area "Qyteti Studenti" | high | [map](https://www.openstreetmap.org/?mlat=41.31993&mlon=19.83455#map=17/41.31993/19.83455) |
| Yzberisht | Bus stops, clinic, post office, pharmacy and sports ground. The turn-off "Kthesa Yzberisht" was left out | high | [map](https://www.openstreetmap.org/?mlat=41.32649&mlon=19.77297#map=17/41.32649/19.77297) |
| Periferi | Not one place | empty on purpose | none |
