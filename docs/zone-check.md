# Rent zone centres: what to check (task 11)

Positions come from `downloads/osm/albania.gpkg` (OpenStreetMap data of 22 December 2026, © OpenStreetMap contributors, ODbL). All centres were drawn on the street map and looked at together, but no one who knows the city has confirmed them yet. Open the links, correct wrong positions in `data/reference/rent_zones.csv` and change only `lat` and `lng`.

| How sure | Zones |
| --- | --- |
| High | 40 |
| Medium | 11 |
| Low | 2 |
| Empty on purpose (Periferi) | 1 |

## How the positions were found

- **Spelling:** ë and e, ç and c, "Rruga e" and "Rruga", "Ish" and capital letters are treated as the same.
- **Street:** the centre of its main carriageway inside the administrative area "Tiranë", moved onto the street. Footways, steps and service roads are left out.
- **Neighbourhood:** the file has no place point for almost all of them. The position is the middle (median) of the bus stops and named places that carry the name, after leaving out far-off ones.
- **Local names:** where the file uses another name, public sources (news, OpenStreetMap, property listings) show which place is meant. The position itself always comes from the file.
- **High:** the street or place itself, or several pieces of evidence that agree.
- **Medium:** the right area, but the centre rests on one feature or on features spread out.
- **Low:** the point may not stand for the flats of the zone.

## Flags

- **Outside the box** (latitude 41.27 to 41.38, longitude 19.72 to 19.90): Kashar.
- **Less than 150 m apart, and it matters:** Rruga e Kavajës (770 euros per month) and 21 Dhjetori (660), 58 m. The middle of the street falls almost on the 21 Dhjetori crossing, so which rent a flat there gets is close to chance. Possible fix, not applied: the middle of the part between Skanderbeg Square and 21 Dhjetori, [41.32761, 19.80963](https://www.openstreetmap.org/?mlat=41.32761&mlon=19.80963#map=17/41.32761/19.80963).
- **Less than 150 m apart:** Komuna e Parisit and Stadiumi Dinamo, 148 m. Both have a rent of 720 euros per month, so the nearest-zone rent is the same either way.
- **Same centre:** none.
- **Close, above the limit:** Ish Blloku and Sheshi Willson, 180 m. Their rents differ (770 and 730 euros per month), so check both.

## Zones

| Zone | How it was found | How sure | Link |
| --- | --- | --- | --- |
| Kashar | Village point "Kashar", the only place point with this name. **Outside the box** (longitude under 19.72), not moved. The rents may describe the much larger administrative area, which reaches the city. A bus stop "Kashar" lies 2 km east: [stop](https://www.openstreetmap.org/?mlat=41.35859&mlon=19.74031#map=17/41.35859/19.74031) | low | [map](https://www.openstreetmap.org/?mlat=41.35202&mlon=19.71917#map=17/41.35202/19.71917) |
| Liqeni Artificial | The file calls the lake "Liqeni i Tiranës". The place is certain, but the middle of the lake is **in the water**, away from any housing, so flats near the lake may be closer to another zone | low | [map](https://www.openstreetmap.org/?mlat=41.30964&mlon=19.82139#map=17/41.30964/19.82139) |
| Ish Parku | Short for "Ish Parku i Autobusave", the former bus park. [Listings](https://duashpi.al/prona/69a086a1b16caff4a80cc383/apartament-212-tek-rezidenca-albaish-parku.html) put it at Rezidenca Alba on Rruga Ndre Mjeda. Used the middle of that street. "Ish-Parku i Mallrave" (goods park) is another place | medium | [map](https://www.openstreetmap.org/?mlat=41.32695&mlon=19.79536#map=17/41.32695/19.79536) |
| Ish Dogana | Customs building "Drejtoria e Përgjithshme e Doganave", 100 m from Rruga Dritan Hoxha, where [listings](https://www.njoftime.com/threads/tirane-shitet-apartament-2-1-kati-6-118-m%C2%B2-188-000-%E2%82%AC-ish-dogana-rruga-dritan-hoxha.1197366/) put Ish Dogana | medium | [map](https://www.openstreetmap.org/?mlat=41.33629&mlon=19.79806#map=17/41.33629/19.79806) |
| Misto Mame | Two places 4 km apart. Used the bus stop: [listings](https://www.century21albania.com/en/property/5500266/shitet-garsoniere-ne-misto-mame-yzberish-tirane-49-2-m2-60-000eur-el135926.html) put Misto Mame at Yzberisht and Rruga Besim Alla, 500 m from it. The school with this name is elsewhere: [school](https://www.openstreetmap.org/?mlat=41.33731&mlon=19.82588#map=17/41.33731/19.82588) | medium | [map](https://www.openstreetmap.org/?mlat=41.31894&mlon=19.78142#map=17/41.31894/19.78142) |
| Farkë | Middle of the two villages, a school, the post office, the mosque and the lake "Liqeni i Farkës", spread over about 2.5 km. The villages: [Farkë e Madhe](https://www.openstreetmap.org/?mlat=41.31239&mlon=19.88280#map=17/41.31239/19.88280), [Farkë e Vogël](https://www.openstreetmap.org/?mlat=41.30529&mlon=19.86569#map=17/41.30529/19.86569) | medium | [map](https://www.openstreetmap.org/?mlat=41.30875&mlon=19.86516#map=17/41.30875/19.86516) |
| Sauk | Middle of the post office, health centre and pharmacy of Sauk. The bus stop "Sauk i Vjetër" (Old Sauk) is 1.4 km west and was left out: [stop](https://www.openstreetmap.org/?mlat=41.29953&mlon=19.83025#map=17/41.29953/19.83025) | medium | [map](https://www.openstreetmap.org/?mlat=41.30025&mlon=19.84662#map=17/41.30025/19.84662) |
| Astir | Halfway between the hotel "Star Hotel - astir" on Rruga Teodor Keko and the footbridge "Ura e Ngushte Astir", 750 m apart | medium | [map](https://www.openstreetmap.org/?mlat=41.33628&mlon=19.77939#map=17/41.33628/19.77939) |
| Ish Ekspozita | "Ekspozita Building", 40 m from Bulevardi Gjergj Fishta, where one listing for "Ish Ekspozita" is | medium | [map](https://www.openstreetmap.org/?mlat=41.32311&mlon=19.81145#map=17/41.32311/19.81145) |
| Qendër | Means "centre". Used the city's place point "Tiranë" at Skanderbeg Square | medium | [map](https://www.openstreetmap.org/?mlat=41.32815&mlon=19.81844#map=17/41.32815/19.81844) |
| Shkozë | Middle of 6 features (bus stop, clinic, shop, kindergarten, market, mosque) spread over about 1.5 km. The hamlet "Kashar (Shkozë)" was left out | medium | [map](https://www.openstreetmap.org/?mlat=41.33435&mlon=19.85755#map=17/41.33435/19.85755) |
| Selitë | Middle of bus stops, clinic, post office and market, spread over about 1 km. The hamlets "Selita e Vogël" were left out | medium | [map](https://www.openstreetmap.org/?mlat=41.31758&mlon=19.79713#map=17/41.31758/19.79713) |
| Ish Fusha e Aviacionit | Bus stops "Fusha Aviacionit" only | medium | [map](https://www.openstreetmap.org/?mlat=41.32993&mlon=19.79766#map=17/41.32993/19.79766) |
| Zogu i Zi | Middle of the roundabout "Sheshi Karl Topia". [OpenStreetMap](https://www.openstreetmap.org/way/37229363) gives "Sheshi Zogu i Zi" as its local name | high | [map](https://www.openstreetmap.org/?mlat=41.33302&mlon=19.80439#map=17/41.33302/19.80439) |
| 21 Dhjetori | Crossing of Rruga e Kavajës and Rruga Muhamet Gjollesha, described in this [news report](https://shqiptarja.com/lajm/report-tv-sjell-pamjet-me-dron-trafiku-rrethi-vicioz-prej-te-cilit-tirana-nuk-ka-shpetim-as-unaza-e-madhe-nuk-ofron-zgjidhje). The name itself is not in the file | high | [map](https://www.openstreetmap.org/?mlat=41.32575&mlon=19.80347#map=17/41.32575/19.80347) |
| Selvia | Two bus stops "Selvija" and the memorial "Selvia", within 50 m | high | [map](https://www.openstreetmap.org/?mlat=41.33308&mlon=19.82278#map=17/41.33308/19.82278) |
| Ish Blloku | Middle of 7 businesses with "Bllok" in their name, all within 250 m, close to Rruga Sami Frashëri and Rruga Abdyl Frashëri. Left out: "Blloku Gintash" (3 km north-west) and "Blloku 1 Maji" (800 m west) | high | [map](https://www.openstreetmap.org/?mlat=41.32013&mlon=19.81551#map=17/41.32013/19.81551) |
| Burgu | Bus stops "Burgu" on Rruga Jordan Misja, next to "313 Boutique Hotel" (the prison was Burgu 313). The prison hospital "Spitali i Burgut", 1.8 km away, was left out | high | [map](https://www.openstreetmap.org/?mlat=41.33657&mlon=19.81206#map=17/41.33657/19.81206) |
| Tregu Elektrik | Bus stop "Tregu Elektrik", 14 m from Rruga Todi Shkurti, where listings put it | high | [map](https://www.openstreetmap.org/?mlat=41.32579&mlon=19.83303#map=17/41.32579/19.83303) |
| Kodra e Priftit | Middle of the streets "Kodra E. Priftit". Rruga Zana Floqi, which listings put in this zone, is 50 m away | high | [map](https://www.openstreetmap.org/?mlat=41.33933&mlon=19.85232#map=17/41.33933/19.85232) |
| Ish-Frigoriferi | Bus stops "Frigoriferi", 200 m from Rruga Besa, where listings put it | high | [map](https://www.openstreetmap.org/?mlat=41.34070&mlon=19.81740#map=17/41.34070/19.81740) |
| Ish Stacioni i Trenit | Between the two bus stops "Stacioni i Trenit" at the end of Bulevardi Zogu I | high | [map](https://www.openstreetmap.org/?mlat=41.33588&mlon=19.81590#map=17/41.33588/19.81590) |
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
